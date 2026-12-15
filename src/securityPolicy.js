'use strict';

const {
  INSTANCE_TIER_ORDER,
  SEARCH_HIGHCPU_TIERS,
  SEARCH_LOWCPU_TIERS,
  stepInstanceTier,
  stepSearchTier
} = require('./constants');

const SENSITIVE_KEY_RE = /(secret|password|token|authorization|private|apikey|api_key|webhook)/i;

function tierRank(tier) {
  if (!tier) return -1;
  const base = String(tier).toUpperCase().replace(/_NVME$/, '');
  return INSTANCE_TIER_ORDER.indexOf(base);
}

function searchTierRank(tier) {
  if (!tier) return -1;
  const upper = String(tier).toUpperCase();
  const hi = SEARCH_HIGHCPU_TIERS.indexOf(upper);
  if (hi !== -1) return hi;
  const lo = SEARCH_LOWCPU_TIERS.indexOf(upper);
  if (lo !== -1) return lo;
  const m = /^S(\d+)_/i.exec(upper);
  return m ? parseInt(m[1], 10) : -1;
}

function isProtectedCluster(cluster, config) {
  const protectedTags = (config && config.protectedTags) || [];
  const tags = (cluster && cluster.tags) || [];
  for (let i = 0; i < protectedTags.length; i++) {
    const pt = protectedTags[i];
    for (let j = 0; j < tags.length; j++) {
      if (
        tags[j] &&
        String(tags[j].key).toLowerCase() === String(pt.key).toLowerCase() &&
        String(tags[j].value).toLowerCase() === String(pt.value).toLowerCase()
      ) {
        return true;
      }
    }
  }
  return false;
}

function resolveEffectiveBounds(cluster, rc, cfg, bounds, isAnalytics) {
  const b = bounds || {};
  let minTier = isAnalytics ? (b.analyticsMinTier || null) : (b.minTier || null);
  let maxTier = isAnalytics ? (b.analyticsMaxTier || null) : (b.maxTier || null);

  // Always intersect with existing compute auto-scaling bounds when enabled
  if (rc) {
    const autoCfg = isAnalytics ? rc.analyticsAutoScaling : rc.autoScaling;
    if (autoCfg && autoCfg.compute && autoCfg.compute.enabled) {
      const aMin = autoCfg.compute.minInstanceSize;
      const aMax = autoCfg.compute.maxInstanceSize;
      if (aMin && (!minTier || (tierRank(aMin) !== -1 && tierRank(aMin) > tierRank(minTier)))) {
        minTier = aMin;
      }
      if (aMax && (!maxTier || (tierRank(aMax) !== -1 && tierRank(aMax) < tierRank(maxTier)))) {
        maxTier = aMax;
      }
    }
  }

  // Always respect org-wide config.maxInstanceSize as the hard ceiling
  if (cfg && cfg.maxInstanceSize) {
    if (!maxTier || (tierRank(cfg.maxInstanceSize) !== -1 && tierRank(maxTier) > tierRank(cfg.maxInstanceSize))) {
      maxTier = cfg.maxInstanceSize;
    }
  }
  return { minTier: minTier, maxTier: maxTier };
}

function checkSearchTierAgainstBounds(tier, bounds) {
  const b = bounds || {};
  const rank = searchTierRank(tier);
  if (rank === -1) return null;
  if (b.searchMaxTier) {
    const maxR = searchTierRank(b.searchMaxTier);
    if (maxR !== -1 && rank > maxR) {
      return 'Target search instanceSize "' + tier + '" exceeds max bound "' + b.searchMaxTier + '"';
    }
  }
  if (b.searchMinTier) {
    const minR = searchTierRank(b.searchMinTier);
    if (minR !== -1 && rank < minR) {
      return 'Target search instanceSize "' + tier + '" is below min bound "' + b.searchMinTier + '"';
    }
  }
  return null;
}

function validateSearchActionAgainstPolicy(action, searchDeployment, clusterBounds) {
  if (!action || action.type !== 'scale') return { allowed: true };
  const specs = (searchDeployment && Array.isArray(searchDeployment.specs)) ? searchDeployment.specs : [];
  if (specs.length === 0) {
    if (action.searchInstanceSize) {
      const err = checkSearchTierAgainstBounds(action.searchInstanceSize, clusterBounds);
      if (err) return { allowed: false, reason: err };
    }
    return { allowed: true };
  }
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const target = action.searchInstanceSize ||
      (action.searchTierDelta && sp.instanceSize ? stepSearchTier(sp.instanceSize, action.searchTierDelta) : null);
    if (target) {
      const err = checkSearchTierAgainstBounds(target, clusterBounds);
      if (err) return { allowed: false, reason: err };
    }
  }
  return { allowed: true };
}

function checkTierAgainstBounds(tier, bounds, label) {
  const rank = tierRank(tier);
  if (rank === -1) return null;
  if (bounds.maxTier) {
    const maxR = tierRank(bounds.maxTier);
    if (maxR !== -1 && rank > maxR) {
      return label + ' "' + tier + '" exceeds max bound "' + bounds.maxTier + '"';
    }
  }
  if (bounds.minTier) {
    const minR = tierRank(bounds.minTier);
    if (minR !== -1 && rank < minR) {
      return label + ' "' + tier + '" is below min bound "' + bounds.minTier + '"';
    }
  }
  return null;
}

function validateActionAgainstPolicy(action, config, cluster, clusterBounds) {
  const cfg = config || {};

  // Protected cluster check
  if (cluster && isProtectedCluster(cluster, cfg)) {
    const mode = cfg.protectedTagMode || 'block_pause';
    if (mode === 'block_all') {
      return { allowed: false, reason: 'Cluster matches protectedTags (protectedTagMode=block_all)' };
    }
    if (mode === 'block_pause' && action.type === 'pause') {
      return { allowed: false, reason: 'Pause blocked on protected cluster (protectedTagMode=block_pause)' };
    }
  }

  // Spend caps & min/max bounds on scale
  if (action.type === 'scale') {
    const specs = (cluster && cluster.replicationSpecs) || [];
    const hasRegions = specs.length > 0;

    if (!hasRegions) {
      const baseBounds = resolveEffectiveBounds(cluster, null, cfg, clusterBounds, false);
      const anBounds = resolveEffectiveBounds(cluster, null, cfg, clusterBounds, true);
      if (action.instanceSize) {
        const err = checkTierAgainstBounds(action.instanceSize, baseBounds, 'Requested instanceSize');
        if (err) return { allowed: false, reason: err };
      }
      if (action.analyticsInstanceSize) {
        const err = checkTierAgainstBounds(action.analyticsInstanceSize, anBounds, 'Requested analyticsInstanceSize');
        if (err) return { allowed: false, reason: err };
      }
    } else {
      for (let s = 0; s < specs.length; s++) {
        const rcs = specs[s].regionConfigs || [];
        for (let r = 0; r < rcs.length; r++) {
          const rc = rcs[r];
          if (action.regionName && rc.regionName !== action.regionName) continue;
          const baseBounds = resolveEffectiveBounds(cluster, rc, cfg, clusterBounds, false);
          const anBounds = resolveEffectiveBounds(cluster, rc, cfg, clusterBounds, true);

          const targetBase = action.instanceSize ||
            (action.tierDelta && rc.electableSpecs && rc.electableSpecs.instanceSize
              ? stepInstanceTier(rc.electableSpecs.instanceSize, action.tierDelta)
              : null);
          if (targetBase) {
            const err = checkTierAgainstBounds(targetBase, baseBounds, 'Target instanceSize');
            if (err) return { allowed: false, reason: err };
          }

          const hasAnalytics = rc.analyticsSpecs && (rc.analyticsSpecs.nodeCount || 0) > 0;
          const targetAn = action.analyticsInstanceSize ||
            (action.analyticsTierDelta && hasAnalytics && rc.analyticsSpecs.instanceSize
              ? stepInstanceTier(rc.analyticsSpecs.instanceSize, action.analyticsTierDelta)
              : null);
          if (targetAn) {
            const err = checkTierAgainstBounds(targetAn, anBounds, 'Target analyticsInstanceSize');
            if (err) return { allowed: false, reason: err };
          }
        }
      }
    }
    const maxRank = cfg.maxInstanceSize ? tierRank(cfg.maxInstanceSize) : -1;
    if (action.autoScaling && action.autoScaling.maxInstanceSize && cfg.maxInstanceSize) {
      const autoMax = tierRank(action.autoScaling.maxInstanceSize);
      if (autoMax !== -1 && maxRank !== -1 && autoMax > maxRank) {
        return {
          allowed: false,
          reason: 'Requested autoscale max "' + action.autoScaling.maxInstanceSize + '" exceeds maxInstanceSize "' + cfg.maxInstanceSize + '"'
        };
      }
    }
    if (action.searchInstanceSize) {
      const sErr = checkSearchTierAgainstBounds(action.searchInstanceSize, clusterBounds);
      if (sErr) return { allowed: false, reason: sErr };
    }
    if (action.diskSizeGB !== undefined && cfg.maxDiskSizeGB && action.diskSizeGB > cfg.maxDiskSizeGB) {
      return {
        allowed: false,
        reason: 'Requested diskSizeGB ' + action.diskSizeGB + ' exceeds maxDiskSizeGB ' + cfg.maxDiskSizeGB
      };
    }
  }

  // Patch field security policy
  if (action.type === 'patch') {
    const blocked = cfg.blockedPatchPaths || [];
    const fields = action.fields || {};
    const keys = Object.keys(fields);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      for (let b = 0; b < blocked.length; b++) {
        if (k === blocked[b] || k.indexOf(blocked[b] + '.') === 0) {
          return { allowed: false, reason: 'Patch path "' + k + '" is blocked by security policy' };
        }
      }
      if (cfg.blockDisablingBackups !== false) {
        if ((k === 'backupEnabled' || k === 'pitEnabled') && fields[k] === false) {
          return { allowed: false, reason: 'Disabling "' + k + '" via tags is blocked by security policy' };
        }
      }
    }
  }

  return { allowed: true };
}

function redactSecrets(input) {
  if (input == null) return input;
  if (typeof input !== 'object') return input;
  if (Array.isArray(input)) {
    return input.map(redactSecrets);
  }
  const out = {};
  const keys = Object.keys(input);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (SENSITIVE_KEY_RE.test(k)) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = redactSecrets(input[k]);
    }
  }
  return out;
}

module.exports = {
  isProtectedCluster,
  validateActionAgainstPolicy,
  validateSearchActionAgainstPolicy,
  redactSecrets
};
