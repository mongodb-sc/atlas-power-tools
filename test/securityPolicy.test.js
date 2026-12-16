'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  validateActionAgainstPolicy,
  validateSearchActionAgainstPolicy,
  isProtectedCluster,
  redactSecrets
} = require('../src/securityPolicy');
const { DEFAULT_CONFIG } = require('../src/constants');

describe('securityPolicy', () => {
  it('blocks destructive/security-sensitive patch fields by default', () => {
    const r1 = validateActionAgainstPolicy(
      { type: 'patch', fields: { terminationProtectionEnabled: false } },
      DEFAULT_CONFIG
    );
    assert.equal(r1.allowed, false);

    const r2 = validateActionAgainstPolicy(
      { type: 'patch', fields: { backupEnabled: false } },
      DEFAULT_CONFIG
    );
    assert.equal(r2.allowed, false);

    const r3 = validateActionAgainstPolicy(
      { type: 'patch', fields: { backupEnabled: true, pitEnabled: true } },
      DEFAULT_CONFIG
    );
    assert.equal(r3.allowed, true);
  });

  it('enforces maxInstanceSize and maxDiskSizeGB spend caps', () => {
    const tooBig = validateActionAgainstPolicy(
      { type: 'scale', instanceSize: 'M200' },
      DEFAULT_CONFIG
    );
    assert.equal(tooBig.allowed, false);

    const tooMuchDisk = validateActionAgainstPolicy(
      { type: 'scale', instanceSize: 'M40', diskSizeGB: 4096 },
      DEFAULT_CONFIG
    );
    assert.equal(tooMuchDisk.allowed, false);

    const ok = validateActionAgainstPolicy(
      { type: 'scale', instanceSize: 'M40', diskSizeGB: 200 },
      DEFAULT_CONFIG
    );
    assert.equal(ok.allowed, true);

    const anTooBig = validateActionAgainstPolicy(
      { type: 'scale', analyticsInstanceSize: 'M200' },
      DEFAULT_CONFIG
    );
    assert.equal(anTooBig.allowed, false);

    const clusterM60 = {
      replicationSpecs: [
        {
          regionConfigs: [
            {
              regionName: 'US_EAST_1',
              electableSpecs: { instanceSize: 'M60', nodeCount: 3 },
              analyticsSpecs: { instanceSize: 'M60', nodeCount: 1 }
            }
          ]
        }
      ]
    };
    // M60 + 2 -> M100 > M80 cap
    assert.equal(
      validateActionAgainstPolicy({ type: 'scale', tierDelta: 2 }, DEFAULT_CONFIG, clusterM60).allowed,
      false
    );
    // M60 + 1 -> M80 <= M80 cap
    assert.equal(
      validateActionAgainstPolicy({ type: 'scale', tierDelta: 1 }, DEFAULT_CONFIG, clusterM60).allowed,
      true
    );
    // Analytics M60 + 2 -> M100 > M80 cap
    assert.equal(
      validateActionAgainstPolicy({ type: 'scale', analyticsTierDelta: 2 }, DEFAULT_CONFIG, clusterM60).allowed,
      false
    );
  });

  it('enforces the strictest intersection of tag bounds, cluster autoScaling bounds, and org maxInstanceSize', () => {
    const clusterWithAuto = {
      replicationSpecs: [
        {
          regionConfigs: [
            {
              regionName: 'US_EAST_1',
              electableSpecs: { instanceSize: 'M30', nodeCount: 3 },
              analyticsSpecs: { instanceSize: 'M30', nodeCount: 1 },
              autoScaling: { compute: { enabled: true, minInstanceSize: 'M20', maxInstanceSize: 'M50' } },
              analyticsAutoScaling: { compute: { enabled: true, minInstanceSize: 'M20', maxInstanceSize: 'M40' } }
            }
          ]
        }
      ]
    };

    // No explicit tag bounds -> inherits M20..M50 from autoScaling
    assert.equal(validateActionAgainstPolicy({ type: 'scale', instanceSize: 'M10' }, DEFAULT_CONFIG, clusterWithAuto).allowed, false);
    assert.equal(validateActionAgainstPolicy({ type: 'scale', instanceSize: 'M60' }, DEFAULT_CONFIG, clusterWithAuto).allowed, false);
    assert.equal(validateActionAgainstPolicy({ type: 'scale', instanceSize: 'M40' }, DEFAULT_CONFIG, clusterWithAuto).allowed, true);

    // Analytics inherits M20..M40 from analyticsAutoScaling
    assert.equal(validateActionAgainstPolicy({ type: 'scale', analyticsInstanceSize: 'M50' }, DEFAULT_CONFIG, clusterWithAuto).allowed, false);
    assert.equal(validateActionAgainstPolicy({ type: 'scale', analyticsInstanceSize: 'M40' }, DEFAULT_CONFIG, clusterWithAuto).allowed, true);

    // Looser tag bounds (M10..M60) cannot widen existing autoScaling bounds (M20..M50)
    const looserTags = { minTier: 'M10', maxTier: 'M60' };
    assert.equal(validateActionAgainstPolicy({ type: 'scale', instanceSize: 'M10' }, DEFAULT_CONFIG, clusterWithAuto, looserTags).allowed, false);
    assert.equal(validateActionAgainstPolicy({ type: 'scale', instanceSize: 'M60' }, DEFAULT_CONFIG, clusterWithAuto, looserTags).allowed, false);
    assert.equal(validateActionAgainstPolicy({ type: 'scale', instanceSize: 'M50' }, DEFAULT_CONFIG, clusterWithAuto, looserTags).allowed, true);

    // Tighter tag bounds (M30..M40) further narrow autoScaling bounds (M20..M50)
    const tighterTags = { minTier: 'M30', maxTier: 'M40' };
    assert.equal(validateActionAgainstPolicy({ type: 'scale', instanceSize: 'M20' }, DEFAULT_CONFIG, clusterWithAuto, tighterTags).allowed, false);
    assert.equal(validateActionAgainstPolicy({ type: 'scale', instanceSize: 'M50' }, DEFAULT_CONFIG, clusterWithAuto, tighterTags).allowed, false);
    assert.equal(validateActionAgainstPolicy({ type: 'scale', instanceSize: 'M40' }, DEFAULT_CONFIG, clusterWithAuto, tighterTags).allowed, true);
  });

  it('enforces schd_search_min_tier and schd_search_max_tier on explicit and relative search scaling', () => {
    const deployment = { specs: [{ instanceSize: 'S30_HIGHCPU_NVME', nodeCount: 2 }] };
    const bounds = { searchMinTier: 'S30_HIGHCPU_NVME', searchMaxTier: 'S50_HIGHCPU_NVME' };

    assert.equal(validateSearchActionAgainstPolicy({ type: 'scale', searchInstanceSize: 'S20_HIGHCPU_NVME' }, deployment, bounds).allowed, false);
    assert.equal(validateSearchActionAgainstPolicy({ type: 'scale', searchInstanceSize: 'S60_HIGHCPU_NVME' }, deployment, bounds).allowed, false);
    assert.equal(validateSearchActionAgainstPolicy({ type: 'scale', searchInstanceSize: 'S40_HIGHCPU_NVME' }, deployment, bounds).allowed, true);
    assert.equal(validateSearchActionAgainstPolicy({ type: 'scale', searchTierDelta: -1 }, deployment, bounds).allowed, false);
    assert.equal(validateSearchActionAgainstPolicy({ type: 'scale', searchTierDelta: 2 }, deployment, bounds).allowed, true);
    assert.equal(validateSearchActionAgainstPolicy({ type: 'scale', searchTierDelta: 3 }, deployment, bounds).allowed, false);

    // Low-CPU ladder & empty deployment specs & direct validateActionAgainstPolicy
    const lowDep = { specs: [{ instanceSize: 'S40_LOWCPU_NVME', nodeCount: 2 }] };
    const lowBounds = { searchMinTier: 'S30_LOWCPU_NVME', searchMaxTier: 'S50_LOWCPU_NVME' };
    assert.equal(validateSearchActionAgainstPolicy({ type: 'scale', searchTierDelta: 2 }, lowDep, lowBounds).allowed, false);
    assert.equal(validateSearchActionAgainstPolicy({ type: 'scale', searchInstanceSize: 'S60_LOWCPU_NVME' }, { specs: [] }, lowBounds).allowed, false);
    assert.equal(validateSearchActionAgainstPolicy({ type: 'pause' }, lowDep, lowBounds).allowed, true);
    assert.equal(validateActionAgainstPolicy({ type: 'scale', searchInstanceSize: 'S60_HIGHCPU_NVME' }, DEFAULT_CONFIG, {}, bounds).allowed, false);
    assert.equal(validateActionAgainstPolicy({ type: 'scale', instanceSize: 'M200' }, DEFAULT_CONFIG, {}).allowed, false);
    assert.equal(validateActionAgainstPolicy({ type: 'scale', analyticsInstanceSize: 'M200' }, DEFAULT_CONFIG, {}).allowed, false);
    assert.equal(validateActionAgainstPolicy({ type: 'scale', autoScaling: { enabled: true, maxInstanceSize: 'M200' } }, DEFAULT_CONFIG, {}).allowed, false);
    assert.deepEqual(redactSecrets([{ apiKey: 'secret', ok: 1 }]), [{ apiKey: '[REDACTED]', ok: 1 }]);
  });

  it('detects protected production clusters via protectedTags', () => {
    const prodCluster = {
      tags: [{ key: 'environment', value: 'production' }]
    };
    const devCluster = {
      tags: [{ key: 'environment', value: 'dev' }]
    };
    assert.equal(isProtectedCluster(prodCluster, DEFAULT_CONFIG), true);
    assert.equal(isProtectedCluster(devCluster, DEFAULT_CONFIG), false);
  });

  it('redacts secrets and authorization tokens from objects and strings', () => {
    const dirty = {
      Authorization: 'Bearer super-secret-token',
      clientSecret: 'my-secret',
      nested: { webhookUrl: 'https://hooks.slack.com/services/T00/B00/XXXX', safe: 'ok' }
    };
    const clean = redactSecrets(dirty);
    assert.equal(clean.Authorization, '[REDACTED]');
    assert.equal(clean.clientSecret, '[REDACTED]');
    assert.equal(clean.nested.webhookUrl, '[REDACTED]');
    assert.equal(clean.nested.safe, 'ok');
  });
});
