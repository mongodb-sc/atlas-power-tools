'use strict';

const DEFAULT_CONFIG = {
  dryRun: true,
  windowMinutes: 15,
  catchUpWindowMinutes: 60,
  atlasApiVersion: '2025-03-12',
  authMode: 'auto', // 'auto' | 'oauth' | 'digest'
  includedProjectIds: [],
  excludedProjectIds: [],
  excludedClusterNames: [],
  protectedTags: [
    { key: 'environment', value: 'production' },
    { key: 'env', value: 'prod' }
  ],
  protectedTagMode: 'block_pause', // 'block_all' | 'block_pause' | 'none'
  blockedPatchPaths: [
    'terminationProtectionEnabled',
    'mongoDBMajorVersion',
    'encryptionAtRestProvider',
    'paused'
  ],
  blockDisablingBackups: true,
  maxInstanceSize: 'M80',
  maxDiskSizeGB: 2048,
  autoCleanupOneTimeTags: true,
  blackoutWindows: [],
  defaultTimezone: 'UTC',
  dailyDigestEnabled: true,
  dailyDigestHour: 9,
  auditRetentionDays: 90,
  webhookMode: 'actions_and_errors', // 'errors_only' | 'actions_and_errors' | 'all' | 'off'
  webhookChannel: 'auto', // 'auto' | 'slack' | 'google_chat' | 'teams' | 'discord' | 'generic'
  // ISO timestamp of the runtime client secret stored in ATLAS_CLIENT_SECRET.
  // The installer and upgrader set this from Atlas. Null until then, and no reminder is sent.
  clientSecretExpiresAt: null,
  clientSecretReminderDays: 30,
  maxRuntimeSeconds: 240,
  stateDbName: 'atlas_power_tools',
  stateServiceName: 'mongodb-atlas'
};

const OUTBOUND_IP_DOCS_URL = 'https://www.mongodb.com/docs/atlas/atlas-ui/triggers/functions/security';

const DEDICATED_M_TIERS = [
  'M10', 'M20', 'M30', 'M40', 'M50', 'M60', 'M80', 'M100', 'M140', 'M200', 'M300', 'M400', 'M700'
];

const DEDICATED_R_TIERS = [
  'R40', 'R50', 'R60', 'R80', 'R200', 'R300', 'R400', 'R700'
];

const SEARCH_HIGHCPU_TIERS = [
  'S20_HIGHCPU_NVME', 'S30_HIGHCPU_NVME', 'S40_HIGHCPU_NVME',
  'S50_HIGHCPU_NVME', 'S60_HIGHCPU_NVME', 'S80_HIGHCPU_NVME'
];

const SEARCH_LOWCPU_TIERS = [
  'S30_LOWCPU_NVME', 'S40_LOWCPU_NVME', 'S50_LOWCPU_NVME', 'S60_LOWCPU_NVME',
  'S80_LOWCPU_NVME', 'S90_LOWCPU_NVME', 'S100_LOWCPU_NVME', 'S110_LOWCPU_NVME'
];

const INSTANCE_TIER_ORDER = [
  'M0', 'M2', 'M5', 'FLEX'
].concat(DEDICATED_M_TIERS, DEDICATED_R_TIERS);

function stepInstanceTier(currentTier, delta) {
  if (!currentTier || !delta) return null;
  const upper = String(currentTier).toUpperCase();
  const isNvme = /_NVME$/.test(upper);
  const base = upper.replace(/_NVME$/, '');
  const ladder = DEDICATED_M_TIERS.indexOf(base) !== -1
    ? DEDICATED_M_TIERS
    : (DEDICATED_R_TIERS.indexOf(base) !== -1 ? DEDICATED_R_TIERS : null);
  if (!ladder) return null;
  const idx = ladder.indexOf(base);
  const nextIdx = Math.max(0, Math.min(ladder.length - 1, idx + delta));
  return ladder[nextIdx] + (isNvme ? '_NVME' : '');
}

function stepSearchTier(currentTier, delta) {
  if (!currentTier || !delta) return null;
  const upper = String(currentTier).toUpperCase();
  const ladder = SEARCH_HIGHCPU_TIERS.indexOf(upper) !== -1
    ? SEARCH_HIGHCPU_TIERS
    : (SEARCH_LOWCPU_TIERS.indexOf(upper) !== -1 ? SEARCH_LOWCPU_TIERS : null);
  if (!ladder) return null;
  const idx = ladder.indexOf(upper);
  const nextIdx = Math.max(0, Math.min(ladder.length - 1, idx + delta));
  return ladder[nextIdx];
}

module.exports = {
  DEFAULT_CONFIG,
  OUTBOUND_IP_DOCS_URL,
  DEDICATED_M_TIERS,
  DEDICATED_R_TIERS,
  SEARCH_HIGHCPU_TIERS,
  SEARCH_LOWCPU_TIERS,
  INSTANCE_TIER_ORDER,
  stepInstanceTier,
  stepSearchTier
};
