# Atlas Power Tools

A 100% serverless, tag-driven **MongoDB Atlas automation & cluster scheduling toolkit** running exclusively on **MongoDB Atlas Triggers & Functions**. Automatically **pause/resume**, **scale electable, analytics, and dedicated Search tiers**, and **patch cluster parameters** on repeatable or one-time schedules across your Atlas organization — backed by an auto-provisioned **M0 audit cluster**, **upcoming event previews**, **full API & webhook request/response logging**, and **safe in-place upgrades**.

> **Live-verified:** All 43 end-to-end test cases in [`docs/MANUAL_TEST_PLAN.md`](docs/MANUAL_TEST_PLAN.md) have been verified against a live MongoDB Atlas organization.

---

## Features

- **Zero External Infrastructure:** Runs entirely on Atlas Scheduled Triggers & Functions — no EC2, Lambda, cron servers, or external state databases.
- **Pause, Resume, Scale & Arbitrary `PATCH`:** Supports electable tier scaling (General `M`, Low-CPU `R`, and `_NVME`), analytics-only scaling, dedicated Atlas Search node scaling (`S*_HIGHCPU_NVME` / `S*_LOWCPU_NVME`), disk/IOPS, electable/read-only/analytics node counts, compute auto-scaling bounds, region-targeted scaling, and arbitrary safe dot-path cluster `PATCH` mutations.
- **Repeatable & One-Time Schedules:** `DAILY`, day-of-week (`MON-FRI`, `SAT+SUN`, `MON+WED+FRI`), day-of-month (`DOM 1+15`), and `ONCE YYYY-MM-DD HH.MM [TZ]` with a pure-JS DST-aware timezone engine.
- **Upcoming Events Preview:** Run `previewUpcomingEvents()` directly from the Atlas UI Function Console to inspect upcoming events, diffs, and policy warnings before anything executes.
- **M0 Audit, Idempotency & Full API Request/Response Logging:** Auto-provisions a free M0 cluster (`power-tools-state`) in a dedicated `atlas-power-tools` project storing `runs`, `executions`, `locks`, and `api_requests` (every Atlas Admin API, OAuth token, and webhook call with request body, response body, HTTP status code, duration in ms, public key/client ID, and any failure — never logging private keys, client secrets, or OAuth tokens).
- **Enterprise Security Guardrails:** Starts in `dryRun: true`, enforces `protectedTags` (e.g., `environment: production`), blocks destructive `patch` fields by default, and enforces the strictest intersection of per-cluster bounds, existing compute auto-scaling bounds, and org-wide spend caps.
- **Multi-Channel Notifications & Daily Digest:** Supports Slack, Google Chat, Microsoft Teams, Discord, and generic HTTPS webhooks, plus a daily 24-hour digest and 30-day client-secret expiry reminders.

---

## Prerequisites, API Keys & IP Access Controls

Atlas Power Tools enforces **2-Credential Separation** so high-privilege keys are never stored inside Atlas Secrets:

### 1. Install-Time Credential (Local Only — Never Stored in Atlas)
- **What is needed:** A MongoDB Atlas **Organization Programmatic API Key** (Public + Private Key).
- **Required Role:** **`Organization Owner`** (required by Atlas to create the `atlas-power-tools` state project, provision the runtime OAuth2 Service Account, and bulk-configure the Service Account's IP Access List).
- **IP Access Control:** Add **only the public IP address of the machine running `npm run install:atlas` / `npm run upgrade`** (e.g., `<your-ip>/32`) to this key's API Access List.
- **Lifecycle:** Used only locally during installation, project onboarding (`npm run grant:projects`), or upgrades. **Never stored in Atlas Secrets.** Revoke or rotate it after setup if you prefer.

### 2. Runtime Credential (Stored in Atlas Secrets)
- **Recommended:** An **OAuth2 Service Account** (`atlas-power-tools-runtime`), created automatically by `npm run install:atlas`.
  - **Organization Role:** **`Organization Read Only`** (to discover projects and clusters).
  - **Project Role:** **`Project Cluster Manager`** granted **only** on the specific projects you want Atlas Power Tools to manage.
  - **IP Access Control:** Atlas enforces *"Require IP Access List for the Atlas Administration API"* by default. **Never disable this setting or allow `0.0.0.0/0`.** The installer automatically bulk-adds the official **Atlas Functions outbound IP addresses** for your chosen cloud region ([MongoDB Function Security Outbound IP Access](https://www.mongodb.com/docs/atlas/atlas-ui/triggers/functions/security)) to the runtime Service Account's API Access List.
- **Legacy Alternative:** A Programmatic API Key (HTTP Digest) with the exact same least-privilege roles (`Organization Read Only` + `Project Cluster Manager` on target projects) and the same Atlas Functions outbound IP Access List.

---

## Emergency Kill Switches

If you ever see unexpected behavior or want to stop Atlas Power Tools immediately, use the fastest option for your scope:

| Scope | Fastest Kill Switch | Time to Take Effect | How to Do It |
|---|---|---|---|
| **Single cluster** | Set cluster tag `schd_enabled` = `false` | Next trigger tick | Atlas UI → Cluster → **Edit Configuration → Resource Tags** → add `schd_enabled` = `false` (or use `schd_snooze_until` to pause temporarily until a timestamp). |
| **Entire org (safe observation)** | Set `SCHEDULER_CONFIG.dryRun` = `true` | Next trigger tick | Atlas UI → `atlas-power-tools` project → **Triggers → Values** → edit `SCHEDULER_CONFIG` → set `"dryRun": true` → **Review Draft & Deploy**. Runs continue logging what *would* happen without mutating any cluster. |
| **Entire org (hard stop — fastest)** | Disable the Scheduled Trigger | **Immediate** | Atlas UI → `atlas-power-tools` project → **Triggers** → toggle **`atlasPowerToolsTrigger`** to **OFF**. Zero functions execute until re-enabled. |
| **Entire org (credential revocation)** | Revoke runtime Service Account or remove project roles | **Immediate** | Atlas UI → **Organization Access Manager → Applications → Service Accounts** → delete `atlas-power-tools-runtime` or revoke its client secret. All Atlas Admin API mutations immediately fail with `401`/`403`. |

---

## Quick Start (Automated Installation)

```bash
git clone https://github.com/mongodb-sc/atlas-power-tools.git
cd atlas-power-tools
npm test
npm run build
npm run install:atlas
```

The installer will:

1. Ask for your Cloud Provider (`AWS`, `AZURE`, or `GCP`) and show **only regions supported by both Atlas App Services and Atlas Free (M0)** (with an optional toggle for non-M0 regions offering nearest-M0 fallback or linking an existing cluster in the state project).
2. Create (or reuse) the `atlas-power-tools` project + M0 `power-tools-state` cluster.
3. Deploy the 5 modular Atlas Functions (`runScheduler`, `evaluateAndApplyCluster`, `sendNotifications`, `previewUpcomingEvents`, `getAuditHistory`), Values, Secrets, and the Scheduled Trigger (starting safely in `dryRun: true`). Missed or failed actions are automatically retried within `catchUpWindowMinutes` (default `60` minutes; already-succeeded actions are locked per cluster and never retried). Expired `schd_*` one-time tags are removed automatically (`autoCleanupOneTimeTags: true`) once past the catch-up window.
4. Bulk-add the region's Atlas Functions outbound IPs to the runtime Service Account's API Access List and print them alongside the official documentation link.

> **Onboarding new projects later:** Atlas Power Tools will not manage clusters in newly created projects until you grant `atlas-power-tools-runtime` the **Project Cluster Manager** role on them. Run `npm run grant:projects` at any time to onboard new projects without re-running the installer or rotating secrets.

> **Client secret lifetime:** Atlas service-account secrets expire (up to 8760 hours / 365 days, or lower if capped by org setting `maxServiceAccountSecretValidityInHours`). While the stored secret is within 30 days of expiry, Atlas Power Tools sends one reminder per day to your webhook. Re-run `npm run install:atlas` before expiry to store a fresh secret (`npm run upgrade` does not rotate secrets).

### Manual Atlas UI Installation

1. Create a dedicated project (`atlas-power-tools`) and an M0 cluster (`power-tools-state`).
2. Under **Triggers → Linked Data Sources**, link `power-tools-state` as `mongodb-atlas`.
3. Under **Values & Secrets**, create Secrets for `ATLAS_CLIENT_ID` & `ATLAS_CLIENT_SECRET` (or `ATLAS_PUBLIC_KEY` & `ATLAS_PRIVATE_KEY`), plus Values `ATLAS_ORG_ID`, `SCHEDULER_CONFIG`, `SCHEDULER_PRESETS`, and `SCHEDULER_VERSION`.
4. Copy the 5 built files from `atlas-app/functions/` (`runScheduler.js`, `evaluateAndApplyCluster.js`, `sendNotifications.js`, `previewUpcomingEvents.js`, `getAuditHistory.js`) into **Triggers → Functions**.
5. Create a Scheduled Trigger (`*/15 * * * *`, or `*/5 * * * *`) pointing to `runScheduler`. Keep the trigger cron aligned with `SCHEDULER_CONFIG.windowMinutes`.

---

## Tag Syntax & Complete Cookbook

All tags strictly use Atlas-allowed characters (`A-Z`, `a-z`, `0-9`, space, `;`, `@`, `_`, `-`, `.`, `+`).

### 1. Control Tags

| Tag Key | Example Value | Description |
|---|---|---|
| `schd_tz` | `America_New_York`, `Asia_Kolkata`, `Europe_London`, `UTC+05.30` | Cluster schedule timezone (default: `UTC`). Uses `_` instead of `/` and `.` instead of `:` for Atlas tag compatibility. Pure-JS DST-aware. |
| `schd_enabled` | `true` / `false` | Per-cluster kill switch. Setting `false` skips all scheduled rules on this cluster. |
| `schd_dry_run` | `true` / `false` | Per-cluster dry-run override (overrides global `SCHEDULER_CONFIG.dryRun`). |
| `schd_preset` | `weekday_dev` or `weekday_dev;weekend_off` | Attach one or more semicolon-separated named schedule profiles from `SCHEDULER_PRESETS`. |
| `schd_snooze_until` | `2026-12-26 00.00` | Temporarily suppress all scheduled mutations on this cluster until the given date/time (in `schd_tz`). |
| `schd_min_tier` / `schd_max_tier` | `M20` / `M60` (or `R40` / `R80`, `M40_NVME`) | Per-cluster min/max electable tier bounds. Intersected with existing compute auto-scaling bounds and global `maxInstanceSize`. |
| `schd_analytics_min_tier` / `schd_analytics_max_tier` | `M10` / `M40` | Per-cluster min/max analytics tier bounds. Intersected with existing analytics auto-scaling bounds and global `maxInstanceSize`. |
| `schd_search_min_tier` / `schd_search_max_tier` | `S20_HIGHCPU_NVME` / `S60_HIGHCPU_NVME` | Per-cluster min/max dedicated Atlas Search tier bounds. Enforced on explicit, relative, and fallback Search scaling. |

### 2. Schedule Expressions (`<when>`)

Every rule tag has the format **`schd_<ruleName>` = `<action>@<when>`**.

| Schedule Type | Syntax | Example | Notes |
|---|---|---|---|
| **Daily** | `DAILY HH.MM` | `DAILY 23.00` | Runs every day at 23:00 in `schd_tz`. |
| **Weekday range** | `MON-FRI HH.MM` | `MON-FRI 08.30` | Supports wrap-around ranges (e.g., `FRI-SUN 22.00`). |
| **Specific weekdays** | `DAY+DAY HH.MM` | `SAT+SUN 10.00`, `MON+WED+FRI 06.00` | Combine days/ranges with `+` (`SUN`, `MON`, `TUE`, `WED`, `THU`, `FRI`, `SAT`). |
| **Day of month** | `DOM D+D HH.MM` | `DOM 1+15 02.00` | Runs on the listed day(s) of each month (`1`–`31`). |
| **One-time** | `ONCE YYYY-MM-DD HH.MM [TZ]` | `ONCE 2026-12-25 06.00 UTC` | Runs once; optional trailing timezone overrides `schd_tz`. Auto-cleaned after `catchUpWindowMinutes` when `autoCleanupOneTimeTags: true`. |

**Precedence rules:**
- `ONCE` rules override recurring rules (`DAILY`, `DOW`, `DOM`) in the same evaluation bucket.
- Inline `schd_*` tags override rules from `schd_preset` in the same bucket.
- At most one lifecycle action (`pause`/`resume`) and one scale action execute per cluster per tick.

### 3. Complete Rule Tag Cookbook

#### Lifecycle (`pause` / `resume`)

| Use Case | Tag Key | Tag Value |
|---|---|---|
| Pause dev cluster weekdays at 8 PM | `schd_night_off` | `pause@MON-FRI 20.00` |
| Resume dev cluster weekdays at 7:30 AM | `schd_morning_on` | `resume@MON-FRI 07.30` |
| Pause for a weekend holiday | `schd_holiday_off` | `pause@ONCE 2026-12-24 18.00` |
| Resume after holiday | `schd_holiday_on` | `resume@ONCE 2026-12-28 07.00` |

#### Compute Scaling (Explicit, Relative, Auto-Scaling, Disk, IOPS, Nodes & Region)

| Use Case | Tag Key | Tag Value |
|---|---|---|
| Explicit scale up + enable compute auto-scaling | `schd_peak_up` | `scale M40;autoscale M20-M60@MON-FRI 08.30` |
| Explicit scale down + disable compute auto-scaling | `schd_peak_down` | `scale M10;autoscale off@MON-FRI 18.00` |
| Relative scale up by N tiers | `schd_step_up` | `scale +2@MON-FRI 08.30` *(or `scale up 2@...`)* |
| Relative scale down by N tiers | `schd_step_down` | `scale -2@MON-FRI 18.00` *(or `scale down 2@...`)* |
| Scale Low-CPU (`R`) or Local NVMe tier | `schd_nvme_up` | `scale M50_NVME@MON-FRI 08.00` *(or `scale R60@...`)* |
| Scale disk size (GB) & custom IOPS | `schd_disk_boost` | `scale M40;disk 500;iops 6000@ONCE 2026-12-25 06.00 UTC` |
| Scale electable + read-only node counts | `schd_nodes_up` | `scale M30;nodes 5;ro_nodes 2@MON-FRI 08.00` |
| Target a single region in a multi-region cluster | `schd_us_only` | `scale M40;region US_EAST_1@MON-FRI 08.00` |
| Scale analytics node count + analytics tier | `schd_an_peak` | `scale analytics_nodes 2;analytics_tier M40@MON-FRI 07.00` |
| Scale analytics tier only (relative) | `schd_an_off` | `scale analytics -1@MON-FRI 19.00` *(or `analytics_tier -1`)* |
| Scale dedicated Atlas Search tier (explicit) | `schd_srch_peak` | `scale search S40_HIGHCPU_NVME;search_nodes 4@MON-FRI 08.00` |
| Scale dedicated Atlas Search tier (relative) | `schd_srch_down` | `scale search -1;search_nodes 2@MON-FRI 20.00` *(or `scale search down 1`)* |
| Apply a named JSON preset from `SCHEDULER_PRESETS` | `schd_custom` | `preset weekend_maintenance@SAT 03.00` |

> **Sharded clusters:** Symmetric sharded clusters (`SHARDED`) are supported automatically — scaling applies uniformly across all shards.

### 4. Arbitrary `patch` Examples (`patch <dot.path> <value>[;<dot.path> <value>...]`)

The `patch` action lets you schedule any safe MongoDB Atlas Cluster `PATCH` field using dot-path notation (booleans and numbers are auto-coerced; multiple fields are separated with `;`):

| Use Case | Tag Key | Tag Value |
|---|---|---|
| Enable Cloud Backups before a release | `schd_bk_on` | `patch backupEnabled true@ONCE 2026-12-20 00.00` |
| Enable Continuous / Point-in-Time Recovery | `schd_pit_on` | `patch pitEnabled true@ONCE 2026-12-20 00.00` |
| Toggle Disk Warming mode before heavy traffic | `schd_warm` | `patch diskWarmingMode FULLY_WARMED@MON-FRI 07.30` |
| Enable BI Connector for weekday reporting | `schd_bi_on` | `patch biConnector.enabled true;biConnector.readPreference analytics@MON-FRI 08.00` |
| Disable BI Connector overnight | `schd_bi_off` | `patch biConnector.enabled false@MON-FRI 20.00` |
| Enable Storage Auto-Scaling | `schd_disk_auto` | `patch autoScaling.diskGBEnabled true@ONCE 2026-12-20 01.00` |
| Tighten TLS minimum protocol version | `schd_tls` | `patch advancedConfiguration.minimumEnabledTlsProtocol TLS1_2@ONCE 2026-12-21 02.00` |
| Disable server-side JS during compliance window | `schd_no_js` | `patch advancedConfiguration.javascriptEnabled false@DOM 1 00.00` |
| Enforce `noTableScan` on staging during load tests | `schd_no_scan` | `patch advancedConfiguration.noTableScan true@MON-FRI 09.00` |
| Update default read/write concern | `schd_wc` | `patch advancedConfiguration.defaultWriteConcern majority@ONCE 2026-12-22 03.00` |

**Blocked by default (`SCHEDULER_CONFIG.blockedPatchPaths` & `blockDisablingBackups: true`):**
- `terminationProtectionEnabled` (cannot disable termination protection via tags)
- `mongoDBMajorVersion` (cannot trigger major version upgrades via tags)
- `encryptionAtRestProvider` (cannot alter encryption settings via tags)
- `paused` (use explicit `pause` / `resume` actions so protected-tag and cooldown guardrails apply)
- Setting `backupEnabled` or `pitEnabled` to `false` (blocked when `blockDisablingBackups: true`)

---

## Cluster Tier Ladders & Automatic Tier Fallback

### Tier Ladders by Class

Relative scaling (`+N` / `-N`) and automatic fallback always stay within the cluster's current hardware class (never silently switching between General Purpose, Low-CPU, or NVMe):

| Class | Tier Ladder (Lowest → Highest) |
|---|---|
| **General Purpose (`M`)** | `M10` → `M20` → `M30` → `M40` → `M50` → `M60` → `M80` → `M100` → `M140` → `M200` → `M300` → `M400` → `M700` |
| **General Purpose Local NVMe (`M*_NVME`)** | Same `M` ladder with `_NVME` suffix preserved (e.g., `M40_NVME` → `M50_NVME` → `M60_NVME` → `M80_NVME` → `M200_NVME` → `M400_NVME`) |
| **Low-CPU (`R` / `R*_NVME`)** | `R40` → `R50` → `R60` → `R80` → `R200` → `R300` → `R400` → `R700` (`_NVME` suffix preserved if present) |
| **Dedicated Atlas Search — High-CPU NVMe** | `S20_HIGHCPU_NVME` → `S30_HIGHCPU_NVME` → `S40_HIGHCPU_NVME` → `S50_HIGHCPU_NVME` → `S60_HIGHCPU_NVME` → `S80_HIGHCPU_NVME` |
| **Dedicated Atlas Search — Low-CPU NVMe** | `S30_LOWCPU_NVME` → `S40_LOWCPU_NVME` → `S50_LOWCPU_NVME` → `S60_LOWCPU_NVME` → `S80_LOWCPU_NVME` → `S90_LOWCPU_NVME` → `S100_LOWCPU_NVME` → `S110_LOWCPU_NVME` |

### Strict Bounds Intersection (Applies to Every Scale & Every Fallback Step)

Before applying a scale — and before **every** automatic fallback retry — Atlas Power Tools computes the **strictest intersection** of all configured bounds:
- **Effective Min Tier** = highest (strictest) of:
  1. Cluster tag (`schd_min_tier`, `schd_analytics_min_tier`, or `schd_search_min_tier`)
  2. Existing cluster compute auto-scaling minimum (`autoScaling.compute.minInstanceSize` / `analyticsAutoScaling.compute.minInstanceSize`, when auto-scaling is enabled)
- **Effective Max Tier** = lowest (strictest) of:
  1. Cluster tag (`schd_max_tier`, `schd_analytics_max_tier`, or `schd_search_max_tier`)
  2. Existing cluster compute auto-scaling maximum (`autoScaling.compute.maxInstanceSize` / `analyticsAutoScaling.compute.maxInstanceSize`, when auto-scaling is enabled)
  3. Org-wide ceiling (`SCHEDULER_CONFIG.maxInstanceSize`, default `M80`)

*Example:* If a cluster has compute auto-scaling enabled with `M20`–`M50` and `schd_max_tier = M60`, the effective ceiling is **`M50`**. Neither a direct scale nor an automatic fallback will ever exceed `M50` or drop below `M20`.

### How Automatic Tier Fallback Works

For both **relative** (`+N`/`-N`) and **explicit** (`M60`, `analytics_tier M60`, `search S40_HIGHCPU_NVME`) scale tags:
- **Scale Up (`OUT_OF_CAPACITY` or unavailable regional tier):** Steps **up 1 tier at a time** on the same class ladder until the `PATCH` succeeds or hits the effective max bound (e.g., `M20` out of capacity → tries `M30` → succeeds).
- **Scale Down (`OUT_OF_CAPACITY`):** Never scales *lower* than requested; instead steps **back up 1 tier at a time** toward the starting tier (e.g., `M80 → M40` fails → tries `M50` → tries `M60`) so you still capture partial cost savings without returning to `M80`.
- **Scale Down (Unavailable Regional Tier):** If a tier does not exist in that region (e.g., `M100`), skips **down** to the next lower tier on the ladder (`M80`) while respecting the effective min bound.
- Every fallback attempt is recorded in `executions.fallbackAttempts` in the M0 audit database.

---

## Previewing Upcoming Events & Audit History

Open **Atlas UI → `atlas-power-tools` → Triggers → Functions**, select a function, and run it in the Console:

```javascript
// Preview all scheduled events across the org for the next 7 days
exports({ days: 7, outputTimezone: "Asia_Kolkata" })

// Filter to a specific project or cluster
exports({ days: 14, projectIds: ["<projectId>"], clusterNames: ["api-staging"] })
```

To inspect past runs, executions, and full API/webhook logs (`atlas_power_tools.runs`, `executions`, `locks`, `api_requests`), run `getAuditHistory`:

```javascript
exports({ days: 7, status: "applied" })
```

Each document in `atlas_power_tools.api_requests` records `timestamp`, `source` (`atlas_admin_api`, `atlas_oauth`, `webhook`), `method`, `url`, `authMode`, `publicKey`/`clientId` (never private keys or secrets), `requestBody`, `responseBody` (OAuth `access_token` redacted), `statusCode`, `durationMs`, `ok`, and `error`.

---

## Upgrading (`v1` → `v2+`) & Rollback

Upgrades are **non-destructive** and never overwrite your existing Secrets, `SCHEDULER_CONFIG` keys, `SCHEDULER_PRESETS`, Trigger cadence, or M0 audit data:

```bash
git pull origin main
npm test
npm run build
npm run upgrade -- --dry-run   # preview version jump, functions, and new config keys
npm run upgrade                # atomic App Services draft deployment
```

**Rollback:** Use Atlas Triggers **Deployment History** in the Atlas UI, or run `git checkout v1.x.x && npm run build && npm run upgrade`.

---

## Future Features Possible with the Atlas Power Tools Stack

Because Atlas Power Tools runs natively on **Atlas Triggers & Functions** with an **M0 state cluster**, least-privilege **Atlas Admin API v2** access, and **multi-channel webhooks**, the same zero-infrastructure architecture can unlock many of the most frequently requested MongoDB Atlas UserVoice / Community Forum capabilities that are unavailable or not natively supported in Atlas today:

1. **Idle Cluster Auto-Pause (Metric-Driven FinOps):** Poll Atlas Measurements API (`CONNECTIONS`, `OPCOUNTER_*`, `CPU`) on dev/QA clusters and automatically pause clusters with zero active connections for *N* consecutive hours — one of the highest-voted Atlas UserVoice requests.
2. **Temporary / Expiring IP Access List & Database User Access:** Tag or schedule JIT IP allowlist entries and temporary read-only DB users that automatically revoke after *N* hours, eliminating stale developer IPs and standing privileges.
3. **Budget-Capped Auto-Downscale & Billing Anomaly Alerts:** Query Atlas Organization Invoices / Pending Costs API daily and notify Slack/Teams (or automatically step down non-prod clusters) when monthly spend crosses configurable thresholds.
4. **Pre-Scale / Pre-Release Automated On-Demand Snapshots:** Trigger an on-demand Atlas Cloud Backup snapshot automatically before a scheduled major cluster change or maintenance window, with custom retention tags.
5. **Org-Wide Tag Compliance & Governance Enforcement:** Continuously audit all clusters across projects for mandatory FinOps/ownership tags (`owner`, `cost_center`, `environment`), posting daily drift reports or auto-applying default tags.
6. **Scheduled Index Lifecycle & Performance Advisor Digest:** Run a weekly Atlas Function digest summarizing Performance Advisor index recommendations, redundant indexes, and top slow-query namespaces directly into Slack/Teams.
7. **Scheduled Maintenance Window & Election-Priority Drills:** Automate predictable `primary` step-down / regional priority shifts for DR game-days and multi-region latency tests on a calendar schedule.
8. **Automated Backup Restore Verification (DR Fire-Drills):** Periodically restore the latest snapshot of a critical cluster into an ephemeral staging project, run a sanity check, report restore RTO to Slack, and terminate the ephemeral cluster automatically.
9. **Cross-Project Alert Configuration Drift Sync:** Keep Alert Configurations and Notification Rules consistent across dozens of Atlas projects from a single declarative JSON Value in `atlas-power-tools`.

---

## Acknowledgements

This project is inspired by [wbleonard/atlas-cluster-automation-v2](https://github.com/wbleonard/atlas-cluster-automation-v2) (MIT License), which demonstrated using Atlas cluster tags with a serverless automation to manage cluster pause schedules. Atlas Power Tools extends that idea with scale, arbitrary parameter, one-time, preview, full API audit logging, automated installation, and in-place upgrades.

---

## Terraform / IaC Note

If you manage Atlas clusters with Terraform (`mongodbatlas_advanced_cluster`), add `lifecycle { ignore_changes = [paused, replication_specs, tags] }` on scheduled clusters. Without `tags`, the next apply puts back the expired `schd_*` one-time tags Atlas Power Tools removed. Set `autoCleanupOneTimeTags: false` instead if Terraform should keep owning those tags.
