'use strict';

const ATLAS_API_BASE = 'https://cloud.mongodb.com/api/atlas/v2';
const ATLAS_OAUTH_TOKEN_URL = 'https://cloud.mongodb.com/api/oauth/token';

function toBase64(str) {
  if (typeof Buffer !== 'undefined') return Buffer.from(str, 'utf8').toString('base64');
  throw new Error('Base64 encoding unavailable in runtime');
}

function parseJsonBody(response) {
  const txt = response && response.body && typeof response.body.text === 'function'
    ? response.body.text()
    : (typeof response.body === 'string' ? response.body : '');
  if (!txt) return {};
  try {
    return JSON.parse(txt);
  } catch (e) {
    return { raw: txt };
  }
}

function sanitizeRespBody(data, redactToken) {
  if (data == null) return null;
  let val = data;
  if (redactToken && typeof data === 'object' && !Array.isArray(data)) {
    val = Object.assign({}, data);
    if (val.access_token) val.access_token = '[REDACTED]';
  }
  try {
    const s = JSON.stringify(val);
    if (s && s.length > 16000) return { truncated: true, preview: s.slice(0, 16000) };
  } catch (e) {
    return null;
  }
  return val;
}

function resolveAuthMode(opts) {
  const mode = opts.authMode || 'auto';
  if (mode !== 'auto') return mode;
  if (opts.clientId && opts.clientSecret) return 'oauth';
  if (opts.publicKey && opts.privateKey) return 'digest';
  throw new Error('No Atlas API credentials configured. Set Service Account (ATLAS_CLIENT_ID/ATLAS_CLIENT_SECRET) or API Key (ATLAS_PUBLIC_KEY/ATLAS_PRIVATE_KEY).');
}

function createAtlasApiClient(opts) {
  const http = opts.http;
  const orgId = opts.orgId;
  const apiVersion = opts.apiVersion || '2025-03-12';
  const pageSize = opts.pageSize || 100;
  const acceptHeader = 'application/vnd.atlas.' + apiVersion + '+json';
  const resolvedAuthMode = resolveAuthMode(opts);
  const onRequest = typeof opts.onRequest === 'function' ? opts.onRequest : null;
  let cachedToken = null;

  async function logCall(meta, t0, statusCode, respBody, ok, error) {
    if (!onRequest) return;
    try {
      await onRequest(Object.assign({
        timestamp: new Date(),
        statusCode: statusCode,
        responseBody: respBody,
        durationMs: Date.now() - t0,
        ok: ok,
        error: error || null
      }, meta));
    } catch (e) {
      // Best-effort logging
    }
  }

  async function getAccessToken() {
    if (cachedToken) return cachedToken;
    const meta = {
      source: 'atlas_oauth',
      method: 'POST',
      url: ATLAS_OAUTH_TOKEN_URL,
      authMode: 'oauth',
      publicKey: null,
      clientId: opts.clientId || null,
      requestBody: { grant_type: 'client_credentials' }
    };
    const t0 = Date.now();
    let resp;
    try {
      resp = await http.post({
        url: ATLAS_OAUTH_TOKEN_URL,
        headers: {
          Authorization: ['Basic ' + toBase64(opts.clientId + ':' + opts.clientSecret)],
          'Content-Type': ['application/x-www-form-urlencoded']
        },
        body: 'grant_type=client_credentials'
      });
    } catch (netErr) {
      await logCall(meta, t0, null, null, false, netErr.message);
      throw netErr;
    }
    const data = parseJsonBody(resp);
    const ok = resp.statusCode < 400 && Boolean(data.access_token);
    const errMsg = ok ? null : (data.error_description || data.error || 'unknown error');
    await logCall(meta, t0, resp.statusCode, sanitizeRespBody(data, true), ok, errMsg);
    if (!ok) {
      throw new Error('OAuth2 token request failed (' + resp.statusCode + '): ' + errMsg);
    }
    cachedToken = data.access_token;
    return cachedToken;
  }

  async function request(method, path, bodyObj) {
    const url = ATLAS_API_BASE + path;
    const req = {
      url: url,
      headers: { Accept: [acceptHeader], 'Content-Type': ['application/json'] }
    };
    if (resolvedAuthMode === 'oauth') {
      req.headers.Authorization = ['Bearer ' + (await getAccessToken())];
    } else {
      req.digestAuth = true;
      req.username = opts.publicKey;
      req.password = opts.privateKey;
    }
    if (bodyObj !== undefined) {
      // Serialize directly; Atlas Functions' encodeBodyAsJSON uses EJSON ($numberDouble) which Admin API rejects.
      req.body = JSON.stringify(bodyObj);
    }
    const meta = {
      source: 'atlas_admin_api',
      method: method,
      url: url,
      path: path,
      authMode: resolvedAuthMode,
      publicKey: resolvedAuthMode === 'digest' ? (opts.publicKey || null) : null,
      clientId: resolvedAuthMode === 'oauth' ? (opts.clientId || null) : null,
      requestBody: bodyObj !== undefined ? bodyObj : null
    };
    const fn = method === 'GET' ? http.get : (method === 'PATCH' ? http.patch : http.post);
    const t0 = Date.now();
    let resp;
    try {
      resp = await fn.call(http, req);
    } catch (netErr) {
      await logCall(meta, t0, null, null, false, netErr.message);
      throw netErr;
    }
    const data = parseJsonBody(resp);
    const ok = resp.statusCode < 400;
    const errDetail = ok ? null : (data.detail || data.reason || data.errorCode || JSON.stringify(data));
    await logCall(meta, t0, resp.statusCode, sanitizeRespBody(data, false), ok, errDetail);

    if (resp.statusCode === 403) {
      throw new Error(
        'Atlas Admin API returned 403 Forbidden for ' + method + ' ' + path +
        '. Check Service Account/API Key permissions and ensure Atlas Functions outbound IPs are on the API Access List.'
      );
    }
    if (!ok) {
      throw new Error('Atlas Admin API error (' + resp.statusCode + ') on ' + method + ' ' + path + ': ' + errDetail);
    }
    return data;
  }

  async function paginate(path) {
    const all = [];
    const sep = path.indexOf('?') === -1 ? '?' : '&';
    for (let pageNum = 1; ; pageNum++) {
      const data = await request('GET', path + sep + 'itemsPerPage=' + pageSize + '&pageNum=' + pageNum);
      const results = Array.isArray(data.results) ? data.results : [];
      for (let i = 0; i < results.length; i++) all.push(results[i]);
      const total = typeof data.totalCount === 'number' ? data.totalCount : all.length;
      if (results.length === 0 || all.length >= total) break;
    }
    return all;
  }

  return {
    listProjects: function () { return paginate('/orgs/' + orgId + '/groups'); },
    listClusters: function (projectId) { return paginate('/groups/' + projectId + '/clusters'); },
    patchCluster: function (projectId, clusterName, payload) {
      return request('PATCH', '/groups/' + projectId + '/clusters/' + encodeURIComponent(clusterName), payload);
    },
    getSearchDeployment: function (projectId, clusterName) {
      return request('GET', '/groups/' + projectId + '/clusters/' + encodeURIComponent(clusterName) + '/search/deployment');
    },
    patchSearchDeployment: function (projectId, clusterName, payload) {
      return request('PATCH', '/groups/' + projectId + '/clusters/' + encodeURIComponent(clusterName) + '/search/deployment', payload);
    }
  };
}

module.exports = { createAtlasApiClient };
