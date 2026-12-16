'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { parseClusterTags } = require('../src/tagParser');
const { evaluateRulesForWindow, resolveConflicts, getEvaluationWindow } = require('../src/scheduleEvaluator');
const { buildClusterPatch, buildSearchDeploymentPatch } = require('../src/patchBuilder');
const { validateActionAgainstPolicy, validateSearchActionAgainstPolicy } = require('../src/securityPolicy');
const { runScheduler } = require('../src/schedulerEngine');
const { DEFAULT_CONFIG } = require('../src/constants');

function makeCluster(overrides = {}) {
  return {
    name: 'prod-app-01',
    stateName: 'IDLE',
    paused: false,
    clusterType: 'REPLICASET',
    backupEnabled: true,
    diskSizeGB: 40,
    tags: [],
    replicationSpecs: [
      {
        zoneName: 'Zone 1',
        regionConfigs: [
          {
            providerName: 'AWS',
            regionName: 'AP_SOUTH_1',
            priority: 7,
            electableSpecs: { instanceSize: 'M20', nodeCount: 3, diskIOPS: 3000 },
            readOnlySpecs: { instanceSize: 'M20', nodeCount: 0 },
            analyticsSpecs: { instanceSize: 'M20', nodeCount: 1 },
            autoScaling: {
              diskGB: { enabled: true },
              compute: { enabled: false, scaleDownEnabled: false }
            }
          }
        ]
      }
    ],
    ...overrides
  };
}

describe('Exhaustive user tag combinations — control tags & formatting', () => {
  it('handles whitespace, non-scheduler tags, and case variations without warnings', () => {
    const tags = [
      { key: 'owner', value: 'platform-team' },
      { key: 'cost-center', value: 'cc-4200' },
      { key: 'schd', value: 'not-a-prefixed-tag' },
      { key: 'my_schd_rule', value: 'ignored-user-tag' },
      { key: ' schd_tz ', value: ' Asia_Kolkata ' },
      { key: 'schd_enabled', value: ' TRUE ' },
      { key: 'schd_dry_run', value: ' False ' },
      { key: 'schd_min_tier', value: 'm10' },
      { key: 'schd_max_tier', value: 'M60' },
      { key: 'schd_analytics_min_tier', value: 'M10' },
      { key: 'schd_analytics_max_tier', value: 'M40' },
      { key: 'schd_search_min_tier', value: 'S20_HIGHCPU_NVME' },
      { key: 'schd_search_max_tier', value: 'S60_HIGHCPU_NVME' },
      { key: 'schd_night', value: ' PAUSE @ MON-FRI 22.00 ' }
    ];

    const parsed = parseClusterTags(tags, {});
    assert.equal(parsed.warnings.length, 0);
    assert.equal(parsed.enabled, true);
    assert.equal(parsed.dryRun, false);
    assert.equal(parsed.timezone, 'Asia_Kolkata');
    assert.equal(parsed.bounds.minTier, 'M10');
    assert.equal(parsed.bounds.maxTier, 'M60');
    assert.equal(parsed.bounds.analyticsMinTier, 'M10');
    assert.equal(parsed.bounds.analyticsMaxTier, 'M40');
    assert.equal(parsed.bounds.searchMinTier, 'S20_HIGHCPU_NVME');
    assert.equal(parsed.bounds.searchMaxTier, 'S60_HIGHCPU_NVME');
    assert.equal(parsed.rules.length, 1);
    assert.equal(parsed.rules[0].action.type, 'pause');
  });

  it('warns on invalid control tag values while keeping valid rules intact', () => {
    const tags = [
      { key: 'schd_min_tier', value: 'INVALID_TIER' },
      { key: 'schd_max_tier', value: 'M999' },
      { key: 'schd_search_min_tier', value: 'M20' },
      { key: 'schd_search_max_tier', value: 'S999_NVME' },
      { key: 'schd_snooze_until', value: 'not-a-date' },
      { key: 'schd_preset', value: 'nonexistent_profile' },
      { key: 'schd_valid', value: 'scale M30@DAILY 09.00' }
    ];

    const parsed = parseClusterTags(tags, {});
    assert.equal(parsed.rules.length, 1);
    assert.equal(parsed.rules[0].name, 'valid');
    assert.ok(parsed.warnings.length >= 5, `expected >= 5 warnings, got ${parsed.warnings.length}`);
  });

  it('parses schd_snooze_until in space-dot format with optional timezone', () => {
    const parsedLocal = parseClusterTags([
      { key: 'schd_tz', value: 'Asia_Kolkata' },
      { key: 'schd_snooze_until', value: '2026-12-20 15.00' }
    ], {});
    assert.equal(parsedLocal.warnings.length, 0);
    assert.equal(parsedLocal.snoozeUntil.year, 2026);
    assert.equal(parsedLocal.snoozeUntil.month, 12);
    assert.equal(parsedLocal.snoozeUntil.day, 20);
    assert.equal(parsedLocal.snoozeUntil.hour, 15);
    assert.equal(parsedLocal.snoozeUntil.minute, 0);

    const parsedUtc = parseClusterTags([
      { key: 'schd_tz', value: 'Asia_Kolkata' },
      { key: 'schd_snooze_until', value: '2026-12-20 15.00 UTC' }
    ], {});
    assert.equal(parsedUtc.warnings.length, 0);
    assert.equal(parsedUtc.snoozeUntil.timezone, 'UTC');
  });

  it('supports Low-CPU R tiers and NVMe tiers in bound tags', () => {
    const parsed = parseClusterTags([
      { key: 'schd_min_tier', value: 'R40' },
      { key: 'schd_max_tier', value: 'R200' },
      { key: 'schd_analytics_min_tier', value: 'M40_NVME' },
      { key: 'schd_analytics_max_tier', value: 'M80_NVME' },
      { key: 'schd_search_min_tier', value: 'S30_LOWCPU_NVME' },
      { key: 'schd_search_max_tier', value: 'S80_LOWCPU_NVME' }
    ], {});
    assert.equal(parsed.warnings.length, 0);
    assert.equal(parsed.bounds.minTier, 'R40');
    assert.equal(parsed.bounds.maxTier, 'R200');
    assert.equal(parsed.bounds.analyticsMinTier, 'M40_NVME');
    assert.equal(parsed.bounds.analyticsMaxTier, 'M80_NVME');
    assert.equal(parsed.bounds.searchMinTier, 'S30_LOWCPU_NVME');
    assert.equal(parsed.bounds.searchMaxTier, 'S80_LOWCPU_NVME');
  });
});

describe('Exhaustive user tag combinations — schedule grammar & edge cases', () => {
  it('parses wrap-around weekday ranges (FRI-MON), multi-day lists, DOM lists, and leap-year ONCE', () => {
    const tags = [
      { key: 'schd_wrap', value: 'scale M10@FRI-MON 23.00' },
      { key: 'schd_list', value: 'scale M30@MON+WED+FRI 08.30' },
      { key: 'schd_sun', value: 'pause@SUN 00.00' },
      { key: 'schd_dom_list', value: 'scale M40@DOM 1+15+31 09.15' },
      { key: 'schd_once_offset', value: 'scale M60@ONCE 2026-12-25 14.30 UTC+05.30' },
      { key: 'schd_once_neg', value: 'scale M20@ONCE 2026-12-25 14.30 UTC-04.00' },
      { key: 'schd_leap', value: 'scale M30@ONCE 2028-02-29 12.00 UTC' }
    ];

    const parsed = parseClusterTags(tags, {});
    assert.equal(parsed.warnings.length, 0);
    assert.equal(parsed.rules.length, 7);

    const wrap = parsed.rules.find((r) => r.name === 'wrap');
    assert.deepEqual(wrap.schedule.daysOfWeek.slice().sort((a, b) => a - b), [0, 1, 5, 6]);

    const list = parsed.rules.find((r) => r.name === 'list');
    assert.deepEqual(list.schedule.daysOfWeek, [1, 3, 5]);

    const domList = parsed.rules.find((r) => r.name === 'dom_list');
    assert.deepEqual(domList.schedule.daysOfMonth, [1, 15, 31]);
  });

  it('rejects invalid times, impossible calendar dates (2026-13-01, 2026-02-29, 2026-04-31), and malformed schedules', () => {
    const badTags = [
      { key: 'schd_t1', value: 'pause@DAILY 24.00' },
      { key: 'schd_t2', value: 'pause@DAILY 12.60' },
      { key: 'schd_t3', value: 'pause@DOM 0 10.00' },
      { key: 'schd_t4', value: 'pause@DOM 32 10.00' },
      { key: 'schd_t5', value: 'pause@FUNDAY 10.00' },
      { key: 'schd_t6', value: 'pause@ONCE 2026-13-01 10.00' },
      { key: 'schd_t6b', value: 'pause@ONCE 2026-02-29 10.00' },
      { key: 'schd_t6c', value: 'pause@ONCE 2026-04-31 10.00' },
      { key: 'schd_t7', value: 'pause@' },
      { key: 'schd_t8', value: '@DAILY 10.00' },
      { key: 'schd_t9', value: 'pause@DAILY 10.00@extra' }
    ];

    const parsed = parseClusterTags(badTags, {});
    assert.equal(parsed.rules.length, 0);
    assert.equal(parsed.warnings.length, badTags.length);
  });
});

describe('Exhaustive user tag combinations — action grammar & multi-clause rules', () => {
  it('parses full multi-clause scale rule with region filter, autoscale, disk, iops, nodes, ro, analytics', () => {
    const parsed = parseClusterTags([
      {
        key: 'schd_full',
        value: 'scale M40;disk 250;iops 4000;nodes 5;ro 2;analytics 1;autoscale M20-M80;region AP_SOUTH_1@DAILY 09.00'
      },
      {
        key: 'schd_off',
        value: 'scale M20;autoscale off@DAILY 21.00'
      }
    ], {});

    assert.equal(parsed.warnings.length, 0);
    const full = parsed.rules.find((r) => r.name === 'full').action;
    assert.equal(full.type, 'scale');
    assert.equal(full.instanceSize, 'M40');
    assert.equal(full.diskSizeGB, 250);
    assert.equal(full.diskIOPS, 4000);
    assert.equal(full.electableNodes, 5);
    assert.equal(full.readOnlyNodes, 2);
    assert.equal(full.analyticsNodes, 1);
    assert.equal(full.regionName, 'AP_SOUTH_1');
    assert.deepEqual(full.autoScaling, { enabled: true, minInstanceSize: 'M20', maxInstanceSize: 'M80' });

    const off = parsed.rules.find((r) => r.name === 'off').action;
    assert.deepEqual(off.autoScaling, { enabled: false });
  });

  it('parses all relative, analytics, and dedicated Search scaling syntaxes', () => {
    const parsed = parseClusterTags([
      { key: 'schd_rel1', value: 'scale +2@DAILY 08.00' },
      { key: 'schd_rel2', value: 'scale -1@DAILY 20.00' },
      { key: 'schd_rel3', value: 'scale up 1@DAILY 09.00' },
      { key: 'schd_rel4', value: 'scale down 2@DAILY 21.00' },
      { key: 'schd_an1', value: 'scale analytics M30@DAILY 08.00' },
      { key: 'schd_an2', value: 'scale analytics +1@DAILY 09.00' },
      { key: 'schd_an3', value: 'scale analytics down 1@DAILY 21.00' },
      { key: 'schd_sr1', value: 'scale search S30_HIGHCPU_NVME@DAILY 08.00' },
      { key: 'schd_sr2', value: 'scale search +1@DAILY 09.00' },
      { key: 'schd_sr3', value: 'scale search -1@DAILY 21.00' },
      { key: 'schd_sr4', value: 'scale search_nodes 4@DAILY 10.00' },
      { key: 'schd_sr5', value: 'scale search S40_HIGHCPU_NVME;search_nodes 3@DAILY 11.00' }
    ], {});

    assert.equal(parsed.warnings.length, 0);
    assert.equal(parsed.rules.length, 12);
    assert.equal(parsed.rules.find((r) => r.name === 'rel1').action.tierDelta, 2);
    assert.equal(parsed.rules.find((r) => r.name === 'rel4').action.tierDelta, -2);
    assert.equal(parsed.rules.find((r) => r.name === 'an1').action.analyticsInstanceSize, 'M30');
    assert.equal(parsed.rules.find((r) => r.name === 'an3').action.analyticsTierDelta, -1);
    assert.equal(parsed.rules.find((r) => r.name === 'sr1').action.searchInstanceSize, 'S30_HIGHCPU_NVME');
    assert.equal(parsed.rules.find((r) => r.name === 'sr2').action.searchTierDelta, 1);
    assert.equal(parsed.rules.find((r) => r.name === 'sr4').action.searchNodes, 4);
    assert.equal(parsed.rules.find((r) => r.name === 'sr5').action.searchInstanceSize, 'S40_HIGHCPU_NVME');
    assert.equal(parsed.rules.find((r) => r.name === 'sr5').action.searchNodes, 3);
  });

  it('parses arbitrary dot-path patch actions with booleans, numbers, strings, and nested paths', () => {
    const parsed = parseClusterTags([
      {
        key: 'schd_patch_multi',
        value: 'patch backupEnabled true;pitEnabled true;diskWarmingMode FULLY_WARMED;advancedConfiguration.minimumEnabledTlsProtocol TLS1_2@DAILY 02.00'
      }
    ], {});

    assert.equal(parsed.warnings.length, 0);
    const fields = parsed.rules[0].action.fields;
    assert.equal(fields.backupEnabled, true);
    assert.equal(fields.pitEnabled, true);
    assert.equal(fields.diskWarmingMode, 'FULLY_WARMED');
    assert.equal(fields['advancedConfiguration.minimumEnabledTlsProtocol'], 'TLS1_2');
  });

  it('rejects invalid scale/patch clauses cleanly with warnings', () => {
    const badActions = [
      { key: 'schd_b1', value: 'scale +0@DAILY 09.00' },
      { key: 'schd_b2', value: 'scale INVALID_TIER@DAILY 09.00' },
      { key: 'schd_b3', value: 'scale search_nodes 0@DAILY 09.00' },
      { key: 'schd_b4', value: 'scale disk -10@DAILY 09.00' },
      { key: 'schd_b5', value: 'scale nodes 0@DAILY 09.00' },
      { key: 'schd_b6', value: 'fly_to_moon@DAILY 09.00' },
      { key: 'schd_b7', value: 'patch@DAILY 09.00' }
    ];

    const parsed = parseClusterTags(badActions, {});
    assert.equal(parsed.rules.length, 0);
    assert.equal(parsed.warnings.length, badActions.length);
  });
});

describe('Exhaustive user tag combinations — end-to-end policy, precedence & engine', () => {
  it('enforces strict intersection of tag bounds, enabled autoscale bounds, and global spend caps', () => {
    const cluster = makeCluster({
      replicationSpecs: [
        {
          zoneName: 'Zone 1',
          regionConfigs: [
            {
              providerName: 'AWS',
              regionName: 'AP_SOUTH_1',
              priority: 7,
              electableSpecs: { instanceSize: 'M20', nodeCount: 3 },
              autoScaling: {
                compute: { enabled: true, scaleDownEnabled: true, minInstanceSize: 'M20', maxInstanceSize: 'M40' }
              }
            }
          ]
        }
      ],
      tags: [
        { key: 'schd_tz', value: 'UTC' },
        { key: 'schd_min_tier', value: 'M10' },
        { key: 'schd_max_tier', value: 'M60' },
        { key: 'schd_up', value: 'scale M50@DAILY 10.00' },
        { key: 'schd_down', value: 'scale M10@DAILY 11.00' }
      ]
    });

    const parsed = parseClusterTags(cluster.tags, {});
    const upRule = parsed.rules.find((r) => r.name === 'up');
    const downRule = parsed.rules.find((r) => r.name === 'down');

    const upPolicy = validateActionAgainstPolicy(upRule.action, DEFAULT_CONFIG, cluster, parsed.bounds);
    assert.equal(upPolicy.allowed, false);
    assert.match(upPolicy.reason, /M40/);

    const downPolicy = validateActionAgainstPolicy(downRule.action, DEFAULT_CONFIG, cluster, parsed.bounds);
    assert.equal(downPolicy.allowed, false);
    assert.match(downPolicy.reason, /M20/);
  });

  it('enforces schd_search_min_tier and schd_search_max_tier on dedicated Search scaling', () => {
    const cluster = makeCluster({
      tags: [
        { key: 'schd_search_min_tier', value: 'S20_HIGHCPU_NVME' },
        { key: 'schd_search_max_tier', value: 'S30_HIGHCPU_NVME' },
        { key: 'schd_sr_too_high', value: 'scale search S40_HIGHCPU_NVME@DAILY 10.00' },
        { key: 'schd_sr_too_low', value: 'scale search S10_HIGHCPU_NVME@DAILY 11.00' },
        { key: 'schd_sr_ok', value: 'scale search S30_HIGHCPU_NVME@DAILY 12.00' }
      ]
    });

    const parsed = parseClusterTags(cluster.tags, {});
    const currentDeployment = { specs: [{ instanceSize: 'S20_HIGHCPU_NVME', nodeCount: 2 }] };
    const check = (name) => {
      const rule = parsed.rules.find((r) => r.name === name);
      return validateSearchActionAgainstPolicy(rule.action, currentDeployment, parsed.bounds);
    };

    assert.equal(check('sr_too_high').allowed, false);
    assert.equal(check('sr_too_low').allowed, false);
    assert.equal(check('sr_ok').allowed, true);
  });

  it('applies non-conflicting scale + patch in the same bucket while ONCE overrides recurring', async () => {
    const patchedBodies = [];
    const cluster = makeCluster({
      tags: [
        { key: 'owner', value: 'checkout-team' },
        { key: 'schd_tz', value: 'UTC' },
        { key: 'schd_rec', value: 'scale M40@DAILY 10.00' },
        { key: 'schd_once', value: 'scale M30@ONCE 2026-12-16 10.00' },
        { key: 'schd_patch', value: 'patch diskWarmingMode FULLY_WARMED@ONCE 2026-12-16 10.00' },
        { key: 'schd_old', value: 'scale M30@ONCE 2026-12-10 10.00' },
        { key: 'schd_broken', value: 'NOT_A_VALID_TAG' }
      ]
    });

    const apiClient = {
      listProjects: async () => [{ id: 'p1', name: 'prod' }],
      listClusters: async () => [cluster],
      patchCluster: async (_pid, _name, body) => {
        patchedBodies.push(body);
        return cluster;
      }
    };

    const executions = [];
    const locks = new Set();
    const stateStore = {
      ensureIndexes: async () => {},
      pruneExpired: async () => {},
      insertRun: async () => {},
      insertExecutions: async (docs) => { for (const d of docs) executions.push(d); },
      getExistingLockKeys: async (keys) => keys.filter((k) => locks.has(k)),
      acquireLock: async (k) => {
        if (locks.has(k)) return false;
        locks.add(k);
        return true;
      },
      recordLockKeys: async (keys) => { for (const k of keys) locks.add(k); }
    };

    const summary = await runScheduler({
      orgId: 'org1',
      config: { ...DEFAULT_CONFIG, dryRun: false, windowMinutes: 5, autoCleanupOneTimeTags: true },
      presets: {},
      api: apiClient,
      stateStore,
      now: new Date('2026-12-16T10:00:00Z')
    });

    assert.equal(summary.errorCount, 0);
    assert.equal(summary.actionsApplied, 2);
    assert.ok(summary.warningCount >= 1);

    const appliedNames = executions.filter((e) => e.status === 'applied').map((e) => e.ruleName).sort();
    assert.deepEqual(appliedNames, ['once', 'patch']);

    // Verify expired schd_old was cleaned up while owner + schd_tz + schd_rec were preserved
    const tagCleanupPatch = patchedBodies.find((b) => Array.isArray(b.tags));
    assert.ok(tagCleanupPatch, 'expected autoCleanupOneTimeTags PATCH');
    const keptKeys = tagCleanupPatch.tags.map((t) => t.key);
    assert.ok(!keptKeys.includes('schd_old'));
    assert.ok(keptKeys.includes('owner'));
    assert.ok(keptKeys.includes('schd_tz'));
    assert.ok(keptKeys.includes('schd_rec'));
  });

  it('blocks prototype pollution paths in arbitrary patch tags', () => {
    const parsed = parseClusterTags([
      { key: 'schd_proto', value: 'patch __proto__.polluted true@DAILY 10.00' },
      { key: 'schd_ctor', value: 'patch constructor.prototype.bad true@DAILY 10.00' }
    ], {});

    for (const rule of parsed.rules) {
      const built = buildClusterPatch(makeCluster(), rule.action);
      assert.equal(({}).polluted, undefined);
      assert.equal(({}).bad, undefined);
      assert.ok(built);
    }
  });

  it('evaluates conflict resolution cleanly when pause collides with scale and patch in the same bucket', () => {
    const parsed = parseClusterTags([
      { key: 'schd_tz', value: 'UTC' },
      { key: 'schd_p', value: 'pause@DAILY 22.00' },
      { key: 'schd_s', value: 'scale M30@DAILY 22.00' },
      { key: 'schd_pt', value: 'patch diskWarmingMode FULLY_WARMED@DAILY 22.00' }
    ], {});

    const win = getEvaluationWindow(new Date('2026-12-16T22:00:00Z'), 5);
    const matches = evaluateRulesForWindow(parsed.rules, win, parsed.timezone);
    const resolved = resolveConflicts(matches);
    assert.equal(resolved.length, 1);
    assert.equal(resolved[0].name, 'p');
  });
});
