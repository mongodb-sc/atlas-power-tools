'use strict';

function buildHighlights(executions) {
  const list = Array.isArray(executions) ? executions : [];
  const highlights = [];
  for (let i = 0; i < list.length; i++) {
    const ex = list[i];
    const hasFallback = Array.isArray(ex.fallbackAttempts) && ex.fallbackAttempts.length > 0;
    const isPolicyBlock = ex.status === 'skipped' && ex.errorMessage && ex.errorMessage.indexOf('Blocked by security policy') === 0;
    if (ex.status !== 'applied' && ex.status !== 'error' && ex.status !== 'dry_run' && !isPolicyBlock && !hasFallback) continue;
    highlights.push({
      projectName: ex.projectName,
      clusterName: ex.clusterName,
      ruleName: ex.ruleName,
      status: ex.status,
      actionSummary: ex.actionSummary || null,
      fallbackCount: hasFallback ? ex.fallbackAttempts.length : 0,
      errorMessage: ex.errorMessage || null
    });
  }
  return highlights;
}

function formatHighlightLine(h) {
  let line = '• [' + h.status.toUpperCase() + '] ' + h.projectName + '/' + h.clusterName + ' (' + h.ruleName + ')';
  if (h.actionSummary) line += ': ' + h.actionSummary;
  if (h.fallbackCount > 0) line += ' [fallback after ' + h.fallbackCount + ' attempt(s)]';
  if (h.errorMessage) line += ' — ' + h.errorMessage;
  return line;
}

function detectWebhookChannel(webhookUrl, configuredChannel) {
  const explicit = String(configuredChannel || 'auto').toLowerCase().trim();
  if (explicit && explicit !== 'auto') return explicit;
  const u = String(webhookUrl || '').toLowerCase();
  if (u.indexOf('hooks.slack.com') !== -1) return 'slack';
  if (u.indexOf('chat.googleapis.com') !== -1) return 'google_chat';
  if (u.indexOf('webhook.office.com') !== -1 || u.indexOf('logic.azure.com') !== -1 || u.indexOf('powerplatform.com') !== -1) return 'teams';
  if (u.indexOf('discord.com/api/webhooks') !== -1 || u.indexOf('discordapp.com/api/webhooks') !== -1) return 'discord';
  return 'generic';
}

function buildChannelPayload(channel, parts) {
  if (channel === 'slack') {
    return {
      text: parts.fullText,
      blocks: [
        { type: 'header', text: { type: 'plain_text', text: parts.title } },
        { type: 'section', text: { type: 'mrkdwn', text: parts.summaryText } }
      ].concat(
        parts.detailLines.length > 0
          ? [{ type: 'section', text: { type: 'mrkdwn', text: parts.detailLines.join('\n') } }]
          : []
      )
    };
  }
  if (channel === 'google_chat') return { text: parts.fullText };
  if (channel === 'teams') return { title: parts.title, text: parts.fullText };
  if (channel === 'discord') {
    return { content: parts.fullText.length > 1990 ? parts.fullText.slice(0, 1987) + '...' : parts.fullText };
  }
  return parts.genericPayload;
}

function sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function redactWebhookUrl(url) {
  const m = String(url || '').match(/^(https?:\/\/[^/?#]+)(\/[^/?#]*)?/i);
  return m ? m[1] + (m[2] || '') + '/[REDACTED]' : '[REDACTED]';
}

function readWebhookRespBody(res) {
  if (!res || res.body == null) return null;
  const txt = typeof res.body.text === 'function' ? res.body.text() : (typeof res.body === 'string' ? res.body : null);
  if (!txt) return null;
  return txt.length > 4000 ? txt.slice(0, 4000) : txt;
}

async function postWebhook(http, webhookUrl, body, retryDelayMs, meta) {
  const req = { url: webhookUrl, headers: { 'Content-Type': ['application/json'] }, body: JSON.stringify(body) };
  const onRequest = meta && typeof meta.onRequest === 'function' ? meta.onRequest : null;
  const safeUrl = redactWebhookUrl(webhookUrl);

  async function tryPost(attempt) {
    const t0 = Date.now();
    let status = null;
    let respBody = null;
    let errMsg = null;
    try {
      const res = await http.post(req);
      status = res && typeof res.statusCode === 'number' ? res.statusCode : 200;
      respBody = readWebhookRespBody(res);
    } catch (err) {
      errMsg = err.message;
    }
    const ok = typeof status === 'number' && status >= 200 && status < 300;
    if (onRequest) {
      try {
        await onRequest({
          timestamp: new Date(),
          source: 'webhook',
          channel: (meta && meta.channel) || 'generic',
          notificationType: (meta && meta.notificationType) || 'unknown',
          method: 'POST',
          url: safeUrl,
          requestBody: body,
          statusCode: status,
          responseBody: respBody,
          durationMs: Date.now() - t0,
          attempt: attempt,
          ok: ok,
          error: ok ? null : (errMsg || ('Webhook HTTP ' + status))
        });
      } catch (e) {
        // Best-effort logging
      }
    }
    return { ok: ok, status: status, error: errMsg };
  }

  let r = await tryPost(1);
  if (r.status === 429 || (r.status !== null && r.status >= 500)) {
    const delay = typeof retryDelayMs === 'number' ? retryDelayMs : 1500;
    if (delay > 0) await sleep(delay);
    r = await tryPost(2);
  }
  if (!r.ok) {
    return { ok: false, statusCode: r.status, reason: r.error || ('Webhook HTTP ' + r.status) };
  }
  return { ok: true, statusCode: r.status };
}

async function deliverChannelNotification(opts, notificationType, parts, extraResult) {
  const webhookUrl = opts.webhookUrl;
  const http = opts.http;
  if (!webhookUrl || !http) return { sent: false };
  if (webhookUrl.indexOf('https://') !== 0) {
    return { sent: false, reason: 'WEBHOOK_URL must use https://' };
  }
  const channel = detectWebhookChannel(webhookUrl, opts.webhookChannel);
  const body = buildChannelPayload(channel, parts);
  const postRes = await postWebhook(http, webhookUrl, body, opts.retryDelayMs, {
    onRequest: opts.onRequest,
    channel: channel,
    notificationType: notificationType
  });
  if (!postRes.ok) {
    return { sent: false, channel: channel, statusCode: postRes.statusCode, reason: postRes.reason };
  }
  return Object.assign({ sent: true, channel: channel }, extraResult);
}

async function sendWebhookNotification(opts) {
  const mode = opts.webhookMode || 'actions_and_errors';
  if (!opts.webhookUrl || mode === 'off' || !opts.http) return { sent: false };
  const summary = opts.summary;
  const highlights = buildHighlights(opts.executions);
  const hasActions = (summary.actionsApplied || 0) > 0 || (summary.dryRunCount || 0) > 0;
  const hasErrors = (summary.errorCount || 0) > 0;
  const hasPolicyOrFallback = highlights.some(function (h) {
    return h.fallbackCount > 0 || (h.errorMessage && h.errorMessage.indexOf('Blocked by security policy') === 0);
  });
  if (mode === 'errors_only' && !hasErrors && !hasPolicyOrFallback) return { sent: false };
  if (mode === 'actions_and_errors' && !hasActions && !hasErrors && !hasPolicyOrFallback) return { sent: false };

  const title = 'Atlas Power Tools Run' + (summary.dryRun ? ' (DRY RUN)' : '');
  const summaryText =
    title + ' | Bucket: ' + summary.bucketKey +
    ' | Scanned: ' + summary.clustersScanned +
    ' | Applied: ' + summary.actionsApplied +
    ' | DryRun: ' + summary.dryRunCount +
    ' | Skipped: ' + summary.skippedCount +
    ' | Errors: ' + summary.errorCount;
  const detailLines = highlights.slice(0, 15).map(formatHighlightLine);
  const fullText = detailLines.length > 0 ? summaryText + '\n' + detailLines.join('\n') : summaryText;

  return deliverChannelNotification(opts, 'run_summary', {
    title: title,
    summaryText: summaryText,
    detailLines: detailLines,
    fullText: fullText,
    genericPayload: { event: 'atlas_power_tools_run', summary: summary, highlights: highlights }
  }, { highlightCount: highlights.length });
}

function buildClientSecretExpiryReminder(opts) {
  const expiresAt = opts && opts.expiresAt;
  const now = opts && opts.now ? new Date(opts.now) : new Date();
  const reminderDays = opts && typeof opts.reminderDays === 'number' ? opts.reminderDays : 30;
  if (!expiresAt || reminderDays <= 0) return null;
  const exp = new Date(expiresAt);
  if (isNaN(exp.getTime()) || isNaN(now.getTime())) return null;
  const msLeft = exp.getTime() - now.getTime();
  if (msLeft > reminderDays * 86400000) return null;
  const days = Math.ceil(msLeft / 86400000);
  const whenText = msLeft <= 0 ? 'has expired' : (days === 1 ? 'expires in 1 day' : 'expires in ' + days + ' days');
  const when = (opts && opts.expiresLocal) || exp.toISOString();
  return {
    daysRemaining: days,
    text: 'Atlas Power Tools runtime client secret ' + whenText + ' (' + when + '). ' +
      'Re-run npm run install:atlas before then so scheduled scaling keeps working. ' +
      'The installer reuses the service account and stores a new secret.'
  };
}

async function sendClientSecretExpiryReminder(opts) {
  if (!opts.webhookUrl || !opts.http || opts.webhookMode === 'off') return { sent: false };
  const built = buildClientSecretExpiryReminder(opts);
  if (!built) return { sent: false };
  const title = 'Atlas Power Tools client secret expiry';
  return deliverChannelNotification(opts, 'client_secret_expiry', {
    title: title,
    summaryText: built.text,
    detailLines: [],
    fullText: title + '\n' + built.text,
    genericPayload: {
      event: 'atlas_power_tools_client_secret_expiry',
      daysRemaining: built.daysRemaining,
      expiresAt: opts.expiresAt
    }
  }, { daysRemaining: built.daysRemaining });
}

async function sendDailyDigestNotification(opts) {
  const tz = opts.timezone || 'UTC';
  const dateKey = opts.dateKey || '';
  const events = Array.isArray(opts.events) ? opts.events : [];
  const title = 'Atlas Power Tools Daily Digest (' + dateKey + ', next 24h)';
  const summaryText = title + ' | Timezone: ' + tz + ' | Scheduled events: ' + events.length;
  const detailLines = events.length > 0
    ? events.slice(0, 25).map(function (ev) {
        return '• ' + ev.scheduledLocal + ' — ' + ev.projectName + '/' + ev.clusterName +
          ' (' + ev.ruleName + '): ' + ev.actionSummary;
      })
    : ['No scheduled cluster events in the next 24 hours.'];
  if (events.length > 25) detailLines.push('...and ' + (events.length - 25) + ' more event(s).');

  return deliverChannelNotification(opts, 'daily_digest', {
    title: title,
    summaryText: summaryText,
    detailLines: detailLines,
    fullText: summaryText + '\n' + detailLines.join('\n'),
    genericPayload: {
      event: 'atlas_power_tools_daily_digest',
      dateKey: dateKey,
      timezone: tz,
      eventCount: events.length,
      events: events
    }
  }, { eventCount: events.length });
}

const NOTIFICATION_SENDERS = {
  run_summary: sendWebhookNotification,
  daily_digest: sendDailyDigestNotification,
  client_secret_expiry: sendClientSecretExpiryReminder
};

function dispatchNotification(kind, payload) {
  const sender = NOTIFICATION_SENDERS[kind || 'run_summary'];
  if (!sender) return Promise.resolve({ sent: false, reason: 'unknown notification type: ' + kind });
  return sender(payload);
}

module.exports = {
  sendWebhookNotification,
  sendDailyDigestNotification,
  sendClientSecretExpiryReminder,
  buildClientSecretExpiryReminder,
  dispatchNotification,
  detectWebhookChannel,
  buildHighlights
};
