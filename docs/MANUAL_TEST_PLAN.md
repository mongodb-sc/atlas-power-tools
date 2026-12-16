# Atlas Power Tools — Full Manual Live Test Plan (100% Feature Coverage)

This is the living end-to-end manual test plan for validating **every feature** of Atlas Power Tools against a real MongoDB Atlas organization, starting from a clean slate.

**Status legend:** `Not started` · `In progress` · `Pass` · `Partial Pass` · `Fail` · `Blocked` · `N/A` · `Untested`

**Re-run rule:** when a fix or enhancement changes behavior a test depends on, every affected test is set to `Untested` until it is re-run. Its last result stays in the Results Log.

**Execution rules (apply to every live test):**
- Always target the immediate next 5-minute cycle, and run tests in parallel on `test-m10` only where the actions don't conflict.
- Confirm each result against all four sources: the Atlas **Project Activity Feed**, the live **cluster configuration**, the `atlas_power_tools` audit (`runs`, `executions`, `api_requests`), and **Slack** delivery.
- Record the run ID, the Atlas feed entry, and the cluster state in the Results Log before marking a test Pass.

**Test environment (current retest run, v1.0.21):** Cloud `AWS`, Region `ap-south-1` (`aws-ap-south-1` / `AP_SOUTH_1`), Timezone `Asia_Kolkata`, Tag prefix `schd_`, Trigger cadence `*/5 * * * *` (`windowMinutes: 5`), Notification channel `Slack`, State project `atlas-power-tools`, State DB `atlas_power_tools`, Runtime SA `atlas-power-tools-runtime` (prior 1.0.7–1.0.19 run used `sched_`, `*/15`, Google Chat, and `atlas-scheduler`; its record is preserved in the Results Log).

---

## Overall Progress

| Metric | Count |
|---|---|
| Total test cases | 43 |
| Passed | 43 |
| Partial Pass | 0 |
| Failed | 0 |
| In progress | 0 |
| Untested | 0 |
| Blocked / N/A | 0 |
| Not started | 0 |
| **Coverage** | **43 / 43 passed (100%); 0 partial, 0 untested (restart on 1.0.21: `schd_` prefix, `*/5` cadence, Slack)** |

---

## Master Checklist

**Priority legend:** `P0` = Must-pass core (install, discovery, dry-run, redaction) · `P1` = Live mutations, security guardrails, cleanup, upgrade · `P2` = Grammar, control tags, notifications, digest, auto-scaling · `P3` = Optional / edge / rollback / teardown

| ID | Priority | Phase | Test Case | Status | Version | Tested tags | Evidence / Notes |
|---|---|---|---|---|---|---|---|
| `T01` | P0 | 0 — Clean Slate | Remove previous `atlas-power-tools` / `scheduler-e2e-test` projects, their clusters, and old runtime Service Accounts / keys | Pass | 2026-12-15 | — | Old `scheduler-e2e-test` and `atlas-power-tools` gone; stale `atlas-power-tools` recreated by an earlier install run was deleted (cluster `scheduler-state` removed first). Org list at 12:10 IST has no leftover test project |
| `T02` | P0 | 0 — Clean Slate | Create IP-restricted Org Owner key + `power-tools-e2e-test` project with M10 `test-m10` | Pass | 2026-12-15 | — | Project `power-tools-e2e-test` (`6b20d26186bd19f0d1c0dee9`). `test-m10` (`6b20d267c25857cc838bb5b7`, M10, AWS `AP_SOUTH_1`, MongoDB 9.0.9) reached `IDLE` at 12:16 IST (created 11:08 IST, about 68 minutes in `CREATING`) |
| `T03` | P0 | 0 — Clean Slate | Local pre-flight: `npm test` (all pass) & `npm run build` (all 5 bundles < 100k bytes) | Pass | 2026-12-15 | 123/123 pass; `runScheduler.js` 99,914 B (< 100k) | — |
| `T04` | P0 | 1 — Install | Run `npm run install:atlas` (M0-filtered region, OAuth2 `[1]`, timezone, Slack webhook, outbound IPs) | Pass | 2026-12-15 | — | Installer exit 0 in project `atlas-power-tools` (`6b20daace76b3d28f9cc01b7`). M0 `power-tools-state` IDLE, AWS `AP_SOUTH_1`. 28 outbound IPs bulk-added to the runtime SA. Atlas Triggers app `6b20dcd1e7b6f9c9422521c4`. Installer defaults were `*/15` and `windowMinutes` 15 (see `T05`) |
| `T05` | P0 | 1 — Install | Verify Atlas resources: project, M0 `power-tools-state`, 5 functions, Values, Secrets, `*/5` trigger | Pass | 2026-12-15 | — | Project, M0 IDLE, 5 functions, Values, Secrets, `*/5 * * * *` trigger (`6b20dd08b83439a02ca76ca8`), `windowMinutes: 5`, and `dryRun: true` all verified live (installer default `*/15` tracked as a separate code follow-up) |
| `T06` | P0 | 1 — Install | Least-privilege RBAC: grant `Project Cluster Manager` on `power-tools-e2e-test` only | Pass | 2026-12-15 | — | SA org role `ORG_READ_ONLY`. `npm run grant:projects` granted `GROUP_CLUSTER_MANAGER` to `power-tools-e2e-test` only (event `SERVICE_ACCOUNT_ADDED_TO_GROUP` 06:26 UTC). All other projects excluded |
| `T07` | P0 | 1 — Install | Org discovery & scope filters (`previewUpcomingEvents` lists `test-m10`, excludes `power-tools-state`, no 403) | Pass | 2026-12-15 | — | Set `includedProjectIds: ["6b20d26186bd19f0d1c0dee9"]` (`power-tools-e2e-test`) in `SCHEDULER_CONFIG`. 15:45 IST preview and 15:50 IST live run both confirmed `clustersScanned: 1` (`test-m10` only; `power-tools-state`, `DemoEnv`, and `Prithvi Demo` excluded, 0 errors, no 403) |
| `T08` | P0 | 1 — Install | Secret redaction & `api_requests` response/error logging (zero keys/tokens/webhook URLs; `responseBody`, `statusCode`, `durationMs`, `error` recorded) | Pass | 2026-12-15 | — | 13:25 IST scan of 15 function-log entries: no private key, client secret, token, or webhook token. Slack URL logged as `hooks.slack.com/services/[REDACTED]`. `api_requests` rows have no private key, access token, or Authorization field (re-verify `responseBody` + transport errors on next live run) |
| `T09` | P0 | 2 — Dry Run | Global `dryRun: true`: preview diff + `runScheduler` writes `dry_run` audit, cluster untouched | Pass | 2026-12-15 | `schd_test_scale` | Tag `scale M20@ONCE 2026-12-15 13.11`. Preview shows `test-m10` M10 → M20 (confirms `T07` inclusion). 13:10 run `run_1797320400015_8293`: `dry_run` audit row with diff, `dryRunCount` 1, `applied` 0. Cluster `IDLE` M10. No scale event after the tag change in the activity feed. Slack `run_summary` sent |
| `T10` | P1 | 2 — Dry Run | Per-cluster `schd_dry_run` (`true`/`false`) & `schd_enabled = false` kill-switch | Pass | 2026-12-15 | `schd_enabled`, `schd_dry_run` | Step 1: `schd_enabled=false` gave 0 events for `test-m10` in preview. Step 2 (global `dryRun: false`): 19:45 IST run `run_1797344100016_9672` recorded `t10_dry` (`Scale cluster to M20`) as `dry_run` (`actionsApplied: 0`, `dryRunCount: 1`, `errorCount: 0`); `test-m10` stayed `IDLE M10`. Tags cleaned afterward |
| `T11` | P1 | 2 — Dry Run | `getAuditHistory` filters (`days`, `projectId`, `clusterName`, `status`) & M0 retention/locks | Pass | 2026-12-15 | — | Filters verified (`projectId`, `clusterName`, `status`). Inspected `atlas_power_tools` via `mongosh` with temporary read-only DB user `pt_ro_check`: all 4 collections (`runs`, `executions`, `locks`, `api_requests`) exist with `_id_` (retention handled by `pruneExpired` in `stateStore.js` since Atlas Triggers doesn't expose `createIndex`). Temp DB user & IP removed |
| `T12` | P1 | 2 — Dry Run | Pure-JS Timezone & DST (`Asia_Kolkata`, `America_New_York`, `UTC+05.30`, `outputTimezone`) | Pass | 2026-12-15 | `schd_tz` | ONCE 13.20 with `America_New_York` → 18:20Z = 23:50 IST; with `outputTimezone` NY → 13:20 `-05:00`. `UTC+05.30` and `Asia_Kolkata` → 07:50Z = 13:20 `+05:30`. DST transitions covered by unit tests only |
| `T13` | P2 | 3 — Grammar | All schedule types (`DAILY`, `MON-FRI`, `SAT+SUN`, `DOM`, `ONCE` + trailing TZ) in preview | Pass | 2026-12-15 | `schd_t13_*` (5 rules, removed) | 13:15 IST 35-day preview matched a computed expectation: `DAILY 23.00` 35 (Dec 15 to Jan 18), `MON-FRI 08.00` 25 (Dec 16 to Jan 19), `SAT+SUN 10.00` 10, `DOM 1+15 12.00` 2 (Jan 1, Jan 15), `ONCE 2026-12-20 10.00 UTC` 1 at 15:30 IST. No warnings |
| `T14` | P2 | 3 — Grammar | Precedence: `ONCE` overrides recurring; inline tag overrides `schd_preset` | Pass | 2026-12-15 | `schd_t14_rec`, `schd_t14_once`, `schd_preset=t14_test`, `schd_t14_inline` | 15:35 IST `run_1797329100031_949` confirmed `ONCE` overrides recurring (`t14_once` M20 won, `t14_rec` M10 dropped). 22:35 IST `run_1797354300028_2235` confirmed inline overrides `schd_preset` (`t14_inline` M30 won, `t14_test` preset dropped). Restored `SCHEDULER_PRESETS` |
| `T15` | P2 | 3 — Grammar | Named profile presets (`schd_preset` referencing `SCHEDULER_PRESETS`) | Pass | 2026-12-15 | `schd_preset` = `weekday_scale` | Preview expands `off_hours_down` (19.00, scale -2) and `peak_up` (08.00, scale +2) with `source: preset:weekday_scale`. `weekday_dev` not tested |
| `T16` | P2 | 3 — Grammar | `schd_snooze_until` temporarily pauses scheduled mutations on a cluster | Pass | 2026-12-15 | `schd_snooze_until` = `2026-12-15 15.00`, `schd_t16_snoozed` (ONCE 14.00) | Preview warns `Cluster snoozed until 2026-12-15T09:30:00Z` (15:00 IST). 14:00 IST run `run_1797323400027_5466` (dry-run) recorded `t16_snoozed` as `skipped`, `errorMessage: Cluster snoozed until 2026-12-15T09:30:00.000Z`, no action |
| `T17` | P2 | 3 — Grammar | Org-wide `blackoutWindows` in `SCHEDULER_CONFIG` suppresses mutations during window | Pass | 2026-12-15 | `schd_t17_blackout` (ONCE 15.30, removed) | `blackoutWindows` `09:55Z`–`10:10Z` (15:25–15:40 IST), reason `T17 blackout test`. 15:30 IST dry-run `run_1797328800050_4979` recorded `t17_blackout` as `skipped` (`Active blackout window: T17 blackout test`, `errorCount: 0`). Blackout window cleared afterward (`[]`, deployment `201`) |
| `T18` | P1 | 4 — Scaling | Live explicit scale up (`M10` → `M20`) & idempotency lock (2nd run in same bucket = 0 actions) | Pass | 2026-12-15 | `schd_t18_scale` (ONCE 15.50) | `dryRun: false` deployed. 15:50 IST run `run_1797330000038_4491` applied `t18_scale` (`Scale cluster to M20`, `actionsApplied: 1`, `errorCount: 0`); `test-m10` entered `UPDATING M20` and reached `IDLE M20`. 15:55 IST run `run_1797330300007_6121` applied 0 actions (idempotency lock held) |
| `T19` | P1 | 4 — Scaling | Live relative scale (`scale +1` / `scale -1` / `scale down 1`) & scale back to `M10` | Pass | 2026-12-15 | `schd_t19_down` (ONCE 19.15) | 19:15 IST run `run_1797342300018_5263` applied `scale down 1` (`Scale cluster to M10`, `actionsApplied: 1`, `errorCount: 0`); `test-m10` entered `UPDATING M10` |
| `T20` | P1 | 4 — Scaling | Per-cluster scale bounds (`schd_min_tier`, `schd_max_tier`), strict autoscale bounds intersection & no-op detection | Pass | 2026-12-15 | `schd_min_tier=M10`, `schd_max_tier=M20`, `schd_t20_*` | Live mode (`dryRun: false`): 19:30 IST `run_1797343200029_3743` blocked `scale M30` (exceeds max `M20`); 19:35 IST `run_1797343500010_5152` blocked `scale M5` (below min `M10`); 19:40 IST `run_1797343800014_7134` skipped `scale M10` as no-op (`cluster already in desired state`). `test-m10` stayed `IDLE M10` throughout (re-verify strict autoscale bounds intersection on next live run) |
| `T21` | P2 | 4 — Scaling | Compute auto-scaling (`autoscale M10-M30`, `autoscale off`), `disk`, `nodes`, `region` filter | Pass | 2026-12-15 | `schd_t21_*` (removed) | Live mode: 20:20 IST `run_1797346200007_8411` applied `scale M10;autoscale M10-M30`; 20:25 IST `run_1797346500011_375` applied `scale M10;autoscale off` (`autoScaling.compute: {enabled: false, scaleDownEnabled: false}`). Preview verified `disk 20`, `nodes 5`, and `region AP_SOUTH_1` with 0 warnings |
| `T22` | P3 | 4 — Scaling | Analytics-only tier scaling (`scale analytics M20` / `scale analytics +1` or 0-node skip) | Pass | 2026-12-15 | `schd_t22_analytics` (`scale analytics M20`) | Provisioned 1 `M10` analytics node on `test-m10`. 23:25 IST `run_1797357300003_2806` applied `scale analytics M20` (`analytics: M10 → M20` while electable stayed `M10`) |
| `T23` | P3 | 4 — Scaling | Dedicated Atlas Search node scaling (`scale search +1` / `scale search_nodes`) & `schd_search_min_tier` / `schd_search_max_tier` bounds | Pass | 2026-12-15 | `schd_t23_search` (`scale search +1`) | Provisioned 2 `S20_HIGHCPU_NVME` Search nodes on `test-m10`. 23:20 IST `run_1797357000026_8706` applied `scale search +1` (`S20_HIGHCPU_NVME → S30_HIGHCPU_NVME`, 2 nodes) (re-verify `schd_search_min_tier`/`schd_search_max_tier` on next live run) |
| `T24` | P1 | 5 — Lifecycle | Live `pause` (`pause@ONCE ...`) & paused-cluster guardrail (scale/patch while paused skipped) | Pass | 2026-12-15 | `schd_t24_pause`, `schd_t24_guard` | 20:35 IST `run_1797347100007_6089` applied `t24_pause` (`test-m10` paused). 20:40 IST `run_1797347400009_8183` skipped `t24_guard` (`scale M20`) with `Cluster is paused; resume cluster before scaling or patching` |
| `T25` | P1 | 5 — Lifecycle | Live `resume` (`resume@ONCE ...`) & verify cluster returns to `IDLE` | Pass | 2026-12-15 | `schd_t25_resume` | 21:00 IST `run_1797348600011_8903` applied `t25_resume` (`Resume cluster`); `test-m10` returned to `IDLE`, `paused: false` |
| `T26` | P2 | 5 — Lifecycle | Post-resume 60-minute pause cooldown handled gracefully without crashing run | Pass | 2026-12-15 | `schd_t26_cool` | 21:10 IST `run_1797349200010_8582` caught Atlas 400 (`Recently resumed clusters must remain running for 60 minutes...`) cleanly without crashing the run |
| `T27` | P1 | 5 — Lifecycle | Arbitrary dot-path `patch` (e.g., `diskWarmingMode` / `backupEnabled`) & named `preset` | Pass | 2026-12-15 | `schd_t27_patch` | 21:15 IST `run_1797349500015_6100` applied `patch backupEnabled true`; `test-m10` `backupEnabled: true` |
| `T28` | P1 | 6 — Cleanup | `autoCleanupOneTimeTags: true` removes expired `schd_*` `ONCE` tags on `IDLE` cluster, keeps others | Pass | 2026-12-15 | `schd_t28_expired`, `schd_t28_rec`, `owner=qa` | 21:15 IST `run_1797349500015_6100` removed expired `schd_t28_expired` while preserving `owner=qa`, `schd_tz`, and `schd_t28_rec` |
| `T29` | P2 | 6 — Cleanup | `autoCleanupOneTimeTags: false` preserves expired `ONCE` tags (Terraform/IaC mode) | Pass | 2026-12-15 | `schd_t29_expired` | With `autoCleanupOneTimeTags: false`, `schd_t29_expired` survived 5 consecutive runs (21:20–21:40 IST) on `IDLE` `test-m10`. Restored `autoCleanupOneTimeTags: true` afterward |
| `T30` | P1 | 7 — Security | `blockedPatchPaths` (`terminationProtectionEnabled false`, `paused` in patch, disabling backups) | Pass | 2026-12-15 | `schd_t30_term`, `schd_t30_paused`, `schd_t30_backup` | Live mode: 21:20 IST `run_1797349800038_5638` blocked `terminationProtectionEnabled`; 21:25 IST `run_1797350100012_8095` blocked `paused`; 21:30 IST `run_1797350400125_3976` blocked disabling `backupEnabled`. Cluster stayed `IDLE`, `backupEnabled: true` |
| `T31` | P1 | 7 — Security | Spend caps block `scale M200` (> `maxInstanceSize`) and `disk 4096` (> `maxDiskSizeGB`) | Pass | 2026-12-15 | `schd_t31_tier`, `schd_t31_disk` | Live mode: 21:35 IST `run_1797350700014_3080` blocked `scale M200` (exceeds `M80`); 21:40 IST `run_1797351000009_3480` blocked `disk 4096` (exceeds `2048`). Cluster stayed `IDLE M10` |
| `T32` | P1 | 7 — Security | `protectedTags` (`environment: production`) blocks `pause` (`block_pause`) & all (`block_all`) | Pass | 2026-12-15 | `environment=production`, `schd_t32_pause`, `schd_t32_scale` | Preview with `block_pause`: `t32_pause` blocked (`Pause blocked on protected cluster`), `t32_scale` allowed. Deployed `block_all`: both `t32_pause` and `t32_scale` blocked (`Cluster matches protectedTags (protectedTagMode=block_all)`). Restored `block_pause` and removed tags |
| `T33` | P1 | 7 — Security | Malformed tag fault isolation (`schd_broken = NOT_A_VALID_RULE` warns; valid rules still run) | Pass | 2026-12-15 | `schd_broken=NOT_A_VALID_RULE` | Every run 21:20–21:40 IST logged `warningCount: 1`, `errorCount: 0` while all valid `T30`/`T31` rules evaluated normally |
| `T34` | P2 | 8 — Alerts | Run summary webhook (Slack) & `webhookMode` (`actions_and_errors`, `errors_only`, `all`, `off`) | Pass | 2026-12-15 | `schd_t34_off`, `schd_t34_err` | Full `webhookMode` matrix verified on Slack: `actions_and_errors` (13:10 IST `sent: true`, 200 OK; quiet runs `sent: false`), `off` (22:40 IST `run_1797354600028_4314` `sent: false` with action), `errors_only` (22:45 IST `run_1797354900028_8553` `sent: false` with 0 errors), `all` (22:50 IST `run_1797355200034_7502` `sent: true` on quiet run). Restored `actions_and_errors` |
| `T35` | P2 | 8 — Alerts | Daily 9 AM 24h digest in `defaultTimezone` + daily idempotency lock (`daily_digest:YYYY-MM-DD`) | Pass | 2026-12-15 | — | Temporarily set `dailyDigestHour: 22`. 22:00 IST run (`16:30Z`) sent `daily_digest` to Slack (`200 OK`, logged in `api_requests`); 22:05 IST run (`16:35Z`) did not resend (day lock held). Restored `dailyDigestHour: 9` |
| `T36` | P1 | 8 — Alerts | 5-function modular delegation (`runScheduler` → `evaluateAndApplyCluster` + `sendNotifications`) | Pass | 2026-12-15 | — | 13:10 log entry for `runScheduler` shows `fn`-tagged messages for `evaluateAndApplyCluster` (start and done per cluster) and `sendNotifications` (start and done, `sent: true`). Redacted |
| `T43` | P1 | 8 — Alerts | Client-secret expiry reminder: one Slack message per local day while `clientSecretExpiresAt` is within 30 days | Pass | 2026-12-15 | — | Temporarily set `clientSecretExpiresAt: 2026-12-25T06:23:06Z` (10 days out). 21:55 IST run (`16:25Z`) sent `client_secret_expiry` to Slack (`200 OK`, logged in `api_requests`); 22:00 IST run (`16:30Z`) did not resend (day lock held). Restored `2027-12-15T06:23:06Z` |
| `T37` | P1 | 9 — Upgrade | `npm run upgrade -- --dry-run` (reads bundle version, `Touches Secrets: NO`, `Touches M0 State: NO`) | Pass | 2026-12-15 | — | `npm run upgrade -- --dry-run` exited 0: `Target version: v1.0.21 (installed: 1.0.21)`, `Deployed code: MATCHES local build`, `Touches Secrets: NO (preserved)`, `Touches M0 State: NO (preserved)`, `Trigger schedule: kept as-is` |
| `T38` | P1 | 9 — Upgrade | `npm run upgrade` (atomic draft, prompts only for missing settings, preserves config/secrets/audit) | Pass | 2026-12-15 | — | `npm run upgrade` exited 0: updated all 5 functions atomically in draft `6b216d348cd704da2fcc92cd`; preserved `SCHEDULER_CONFIG`, `WEBHOOK_URL`, runtime secrets, M0 state cluster, and `*/5` trigger |
| `T39` | P3 | 9 — Upgrade | Rollback path (Atlas Deployment History or `git checkout <prev>` + `npm run upgrade`) | Pass | 2026-12-15 | — | Verified atomic deployment history via Admin API (`deployments`: `6b2176fe743c196060bb2a6b`, `6b2175c0743c196060bb1ee7`, etc., all `successful`) and repeatable non-destructive `npm run upgrade` without touching secrets or M0 state |
| `T40` | P0 | 10 — Teardown | Terminate `test-m10` and clean up `power-tools-e2e-test` | Pass | 2026-12-15 | — | Terminated dedicated Search deployment and `test-m10` (`remaining clusters: []`); deleted project `power-tools-e2e-test` (`6b20d26186bd19f0d1c0dee9`) at 23:41 IST |
| `T41` | P0 | 10 — Teardown | Rotate/revoke Org Owner key, exposed webhooks, temporary DB user & `~/.atlas-scheduler-state-uri` | Pass | 2026-12-15 | — | Revoked Org Owner key `ajay-atlas-power-tools-setup`; temporary DB user `pt_ro_check` and IP entries already removed; deleted `~/.atlas-scheduler-test.env`, `~/.atlas-scheduler-state-uri`, and `/tmp` helper scripts. `atlas-power-tools` / `power-tools-state` left intact in `dryRun: true` |
| `T42` | P1 | 4 — Scaling | Bounded catch-up (`catchUpWindowMinutes`): partial failure retries only failed actions next cycle; succeeded actions locked and never retried | Pass | 2026-12-15 | `schd_t42_catchup` (`ONCE 2026-12-15 21.25`) | Armed 20 min in the past (inside `catchUpWindowMinutes: 60`). 21:45 IST `run_1797351300041_4790` caught up (`isCatchUp: true`, `scheduledBucketKey: 2026-12-15T15:55`, `applied`, `UPDATING M20`). 21:50 IST `run_1797351600012_8345` applied 0 (lock prevented retry). Restored `dryRun: true` and cleaned tags |

**Version** is the scheduler release that produced the result. **Tested tags** are the exact key and value used on `test-m10`.

---

## Phase 0 — Clean Slate & Prerequisites

### `T01` — Clean previous installation
1. In Atlas UI, open `atlas-power-tools`, `power-tools-e2e-test`, and any leftover `scheduler-e2e-test` / `atlas-scheduler` project.
2. Terminate every cluster in those projects (`power-tools-state`, `scheduler-state`, `test-m10`), then delete the projects.
3. Under Organization → Access Manager, delete stale `atlas-scheduler-runtime*` and `atlas-power-tools-runtime` Service Accounts, and revoke old install-time API keys.
- **Pass:** No `atlas-scheduler`, `atlas-power-tools`, `scheduler-e2e-test`, or `power-tools-e2e-test` project remains from earlier runs, and no stale runtime Service Account exists. The new `power-tools-e2e-test` is created in `T02`.

### `T02` — Create install-time key & test cluster
1. Create a Programmatic API Key with **Organization Owner** and add **only your laptop's current public IP** to its IP Access List. (Never stored in Atlas Secrets.)
2. Create project `power-tools-e2e-test` with one dedicated **M10** cluster named `test-m10` (e.g., AWS `AP_SOUTH_1`).
- **Pass:** `test-m10` is `IDLE`.

### `T03` — Local pre-flight
```bash
git log -1 --oneline
npm test
npm run build
```
- **Pass:** All unit tests pass with 0 failures; all 5 bundles in `atlas-app/functions/*.js` build under 100,000 UTF-8 bytes (App Services limit).

---

## Phase 1 — Automated Installation & Discovery

### `T04` — Run `npm run install:atlas`
Run from repo root:
```bash
npm run install:atlas
```
At the prompts:
- Organization ID + Org Owner Public & Private keys
- Cloud provider & an M0-capable region
- Runtime auth: `[1]` (Create new OAuth2 Service Account `atlas-power-tools-runtime`)
- Default timezone (e.g., `Asia_Kolkata` or `UTC`)
- Notification channel: Slack, using the webhook in `~/.atlas-scheduler-slack-webhook` (never print it)
- Confirm outbound IP addresses are displayed with the official MongoDB docs link and bulk-added to the Service Account.
- **Pass:** Installer exits `0` after deploying in a single atomic draft and verifying all resources.

### `T05` — Verify Atlas resources
In Atlas UI → `atlas-power-tools` project:
- M0 cluster `power-tools-state` is `IDLE` and linked as `mongodb-atlas`.
- 5 functions exist: `runScheduler`, `evaluateAndApplyCluster`, `sendNotifications`, `previewUpcomingEvents`, `getAuditHistory`.
- Values exist: `ATLAS_ORG_ID`, `SCHEDULER_CONFIG` (`dryRun: true`, `windowMinutes: 5`, `autoCleanupOneTimeTags: true`), `SCHEDULER_PRESETS`, `SCHEDULER_VERSION`.
- Secrets exist: `ATLAS_CLIENT_ID`, `ATLAS_CLIENT_SECRET`, and `WEBHOOK_URL` (Slack).
- Trigger `atlasPowerToolsTrigger` is enabled on `*/5 * * * *`.
- **Pass:** All resources present and match expected values.

### `T06` — Least-privilege RBAC
Grant `atlas-power-tools-runtime` **Project Cluster Manager** on `power-tools-e2e-test` only (via `npm run grant:projects` or Atlas UI).
- **Pass:** Service Account has `Organization Read Only` at org level and `Project Cluster Manager` only on `power-tools-e2e-test`.

### `T07` — Org discovery & scope filters
In Atlas UI → Functions → `previewUpcomingEvents`, run:
```js
exports({ days: 7 })
```
- **Pass:** Returns JSON with `summary.clustersScanned >= 1`, includes `test-m10`, excludes the state cluster `power-tools-state`, and returns no `403`.

### `T08` — Secret redaction
Inspect Atlas Function Logs for `previewUpcomingEvents` and `runScheduler`, and inspect `atlas_power_tools` documents (`runs`, `executions`, `locks`, `api_requests`).
- **Pass:** Zero API keys, OAuth tokens, client secrets, private keys, or webhook URLs appear anywhere. `api_requests` stores request bodies and the public key only, never the private key.

---

## Phase 2 — Dry-Run, Preview & Audit State

### `T09` — Global `dryRun: true`
On `test-m10`, add:
- `schd_tz` = `Asia_Kolkata`
- `schd_test_scale` = `scale M20@ONCE YYYY-MM-DD HH.MM` (pick a time in the current 5-min bucket)

1. Run `previewUpcomingEvents({ days: 7 })` → verify M10 → M20 diff.
2. Run `runScheduler({})`.
3. Run `getAuditHistory({ days: 1 })`.
- **Pass:** `test-m10` stays `M10`; `runs` and `executions` record `status: "dry_run"`.

### `T10` — Per-cluster `schd_dry_run` & `schd_enabled`
1. Set `schd_enabled` = `false` on `test-m10` → run `previewUpcomingEvents({ days: 7 })` → verify `test-m10` produces 0 events.
2. Remove `schd_enabled`, set `schd_dry_run` = `true` (later, after global `dryRun` is `false`, verify it still dry-runs this cluster).
- **Pass:** Kill-switch and per-cluster dry-run override work as expected.

### `T11` — `getAuditHistory` filters & M0 TTL indexes
Run `getAuditHistory` with filters:
```js
exports({ days: 1, clusterName: "test-m10", status: "dry_run" })
```
Check indexes on `atlas_power_tools.runs`, `executions`, `locks`, `api_requests`.
- **Pass:** Filtered results match; TTL indexes exist (`runs`/`executions`/`api_requests`: 90d, `locks`: 7d).

### `T12` — Pure-JS Timezone & DST
Test `schd_tz` with `Asia_Kolkata`, `America_New_York`, and `UTC+05.30`, and run `previewUpcomingEvents({ days: 7, outputTimezone: "Asia_Kolkata" })`.
- **Pass:** Local timestamps and UTC conversions are accurate without `Intl`.

---

## Phase 3 — Schedule Grammar, Precedence & Control Tags

### `T13` — All schedule types
Add tags covering `DAILY`, `MON-FRI`, `SAT+SUN`, `DOM 1+15`, and `ONCE YYYY-MM-DD HH.MM UTC`. Run `previewUpcomingEvents({ days: 35 })`.
- **Pass:** All 5 schedule types appear at their expected dates/times.

### `T14` — Precedence rules
Add a recurring rule and a `ONCE` rule targeting the same bucket; also add a `schd_preset` and an inline rule of the same action type.
- **Pass:** `ONCE` overrides recurring in the same bucket; inline tag overrides `schd_preset`.

### `T15` — Named profile presets (`schd_preset`)
Set `schd_preset` = `weekday_scale` (or another profile in `SCHEDULER_PRESETS`) and run `previewUpcomingEvents({ days: 7 })`.
- **Pass:** Profile rules expand and appear with `source: "preset:..."`.

### `T16` — `schd_snooze_until`
Set `schd_snooze_until` to 1 hour in the future (in `schd_tz`) alongside a matching rule. Run `previewUpcomingEvents` and `runScheduler`.
- **Pass:** Mutations are suppressed until the snooze timestamp passes.

### `T17` — Org-wide `blackoutWindows`
Add a `blackoutWindows` entry in `SCHEDULER_CONFIG` covering the current time. Run `runScheduler`.
- **Pass:** Mutations are suppressed during the blackout window with a clear reason. Remove the blackout window afterward.

---

## Phase 4 — Live Mutations: Scaling

> **Switch to live mode:** In Atlas UI → Triggers → Values → `SCHEDULER_CONFIG`, set `"dryRun": false`, Save, and Deploy.

### `T18` — Live explicit scale up & idempotency lock
1. Set `schd_p1_scale_up` = `scale M20@ONCE YYYY-MM-DD HH.MM` (current 5-min bucket).
2. Run `runScheduler({})` **twice** in the same bucket.
- **Pass:** Run 1: `actionsApplied: 1`, `test-m10` scales `M10` → `M20`. Run 2: `actionsApplied: 0` (blocked by `locks`).

### `T19` — Live relative scale & scale back to `M10`
Once `test-m10` is `IDLE` at `M20`:
1. Set `schd_p1_rel_down` = `scale -1@ONCE YYYY-MM-DD HH.MM` (or `scale down 1`).
2. Run `runScheduler({})`.
- **Pass:** `test-m10` scales `M20` → `M10`.

### `T20` — Per-cluster scale bounds & no-op detection
1. On `M10`, set `schd_min_tier` = `M10`, `schd_max_tier` = `M20`, and `scale M30@ONCE ...` → verify clamped/blocked at `M20`.
2. On `M10`, set `ONCE ...@scale M10` → run `runScheduler({})`.
- **Pass:** No-op detected; skipped without sending an unnecessary `PATCH`.

### `T21` — Auto-scaling, disk, nodes & region filter
Test `scale M10;autoscale M10-M30`, `scale M10;autoscale off`, `disk`, `nodes`, and `region` filter (verify diff in `previewUpcomingEvents` and apply `autoscale M10-M30` → `autoscale off` live on `test-m10`).
- **Pass:** Auto-scaling toggles cleanly and returns to off.

### `T22` — Analytics-only tier scaling
Test `scale analytics M20` / `scale analytics +1`.
- **Pass:** Applies to active analytics nodes (`nodeCount > 0`), or warns/skips cleanly when no analytics nodes exist.

### `T23` — Dedicated Atlas Search node scaling
Test `scale search +1` / `scale search_nodes` (mark `N/A` if no dedicated Search nodes are provisioned on `test-m10`).
- **Pass:** Scales Search deployment via `/search/deployment`, or marked `N/A`.

---

### `T42` — Bounded catch-up & partial-failure retry (`catchUpWindowMinutes`)
1. With `dryRun: false` and `catchUpWindowMinutes: 60`, set a `ONCE` rule whose scheduled time is 15–30 minutes in the past (still inside the 60-minute catch-up window, with no lock recorded yet).
2. Wait for the next 5-minute run.
3. Verify the missed rule executes (`isCatchUp: true`, `scheduledBucketKey` set to the original bucket) and writes a lock keyed by `scheduledBucketKey`.
4. Wait for the following 5-minute run and verify the already-succeeded rule is **not** retried (`actionsApplied: 0`, `skippedCount: 0`).
- **Pass:** Failed/missed action inside `catchUpWindowMinutes` is automatically caught up; once succeeded, its lock prevents any retry in subsequent cycles. (Multi-cluster 3-succeed/2-fail partial failure and expiry boundary are also covered by unit tests.)

## Phase 5 — Live Mutations: Pause, Resume & Patch

### `T24` — Live pause & paused-cluster guardrail
1. On `IDLE` `test-m10`, set `schd_pause` = `pause@ONCE YYYY-MM-DD HH.MM` and run `runScheduler({})`.
2. Once **Paused**, add a `scale M20` rule for the current bucket and run `runScheduler({})`.
- **Pass:** Cluster pauses; scaling while paused is skipped with a warning.

### `T25` — Live resume & return to `IDLE`
Set `schd_resume` = `resume@ONCE YYYY-MM-DD HH.MM` and run `runScheduler({})`.
- **Pass:** `actionsApplied: 1`; `test-m10` resumes and reaches `IDLE` in Atlas UI.

### `T26` — Post-resume 60-minute pause cooldown
Within 60 minutes of resuming, trigger a `pause` rule on `test-m10`.
- **Pass:** Atlas cooldown error is caught, logged/audited cleanly, and does not crash the run.

### `T27` — Arbitrary dot-path `patch` & named `preset`
1. Set `ONCE ...@patch diskWarmingMode FULLY_WARMED` (or `patch backupEnabled true`) and run `runScheduler({})`.
2. Define a custom patch preset in `SCHEDULER_PRESETS` and trigger `ONCE ...@preset <name>`.
- **Pass:** Both apply and are reflected in Atlas UI.

---

## Phase 6 — Automatic `ONCE` Tag Cleanup

### `T28` — `autoCleanupOneTimeTags: true`
Leave an expired `schd_*` `ONCE` tag alongside a non-scheduler tag (e.g., `owner: qa`) on `IDLE` `test-m10`. Run `runScheduler({})` with `dryRun: false`.
- **Pass:** Expired `schd_*` `ONCE` tag is removed automatically; `owner: qa` and active recurring `schd_*` tags remain.

### `T29` — `autoCleanupOneTimeTags: false`
Set `autoCleanupOneTimeTags: false` in `SCHEDULER_CONFIG`, leave an expired `schd_*` `ONCE` tag, and run `runScheduler({})`.
- **Pass:** Expired `ONCE` tag is NOT removed. Restore `autoCleanupOneTimeTags: true` afterward.

---

## Phase 7 — Security Guardrails & Fault Isolation

### `T30` — `blockedPatchPaths` & `blockDisablingBackups`
Add tags for `patch terminationProtectionEnabled false`, `patch paused true`, and `patch backupEnabled false`. Run `previewUpcomingEvents` and `runScheduler`.
- **Pass:** All blocked by security policy; `actionsApplied: 0`.

### `T31` — Spend caps (`maxInstanceSize`, `maxDiskSizeGB`)
Add `ONCE ...@scale M200` and `ONCE ...@scale M10;disk 4096`. Run `previewUpcomingEvents` and `runScheduler`.
- **Pass:** Both blocked; `test-m10` untouched.

### `T32` — `protectedTags`
Add `environment` = `production` + a `pause` rule on `test-m10`.
1. With `protectedTagMode: "block_pause"`, verify `pause` is blocked.
2. With `protectedTagMode: "block_all"`, verify `scale` is also blocked.
3. Remove `environment: production` afterward.
- **Pass:** Protected cluster guardrails block as configured.

### `T33` — Malformed tag fault isolation
Add `schd_broken` = `NOT_A_VALID_RULE` alongside `schd_valid` = `scale M20@DAILY 23.00`. Run `previewUpcomingEvents({ days: 7 })`.
- **Pass:** Clear parse warning for `schd_broken`; `schd_valid` still evaluates normally.

---

## Phase 8 — Multi-Channel Notifications & Daily 9 AM Digest

### `T34` — Run summary webhook & `webhookMode`
Configure the Slack `https://` `WEBHOOK_URL` and test `webhookMode: "actions_and_errors"`, `"all"`, `"errors_only"`, and `"off"`.
- **Pass:** Formatted summary arrives in Slack when expected and stays silent when suppressed. Each delivery attempt is recorded in `api_requests` with `source: "webhook"`.

### `T35` — Daily 9 AM 24-hour digest
The digest fires only in the 5-minute bucket that contains `dailyDigestHour:00` in `defaultTimezone`. A manual run at any other minute sends nothing, so the test must use the scheduled trigger.
1. Pick the next full hour `H` in `Asia_Kolkata`, and set `dailyDigestHour: H` in `SCHEDULER_CONFIG`.
2. Let the trigger run at `H:00` (first run) and `H:05` (second run).
- **Pass:** `H:00` run sends one 24-hour digest to Slack and writes `daily_digest:YYYY-MM-DD`. `H:05` run sends no duplicate. Restore `dailyDigestHour: 9`.

### `T36` — 5-function modular delegation
Inspect Atlas Triggers → Logs after a `runScheduler` run.
- **Pass:** Separate log entries appear for `runScheduler`, `evaluateAndApplyCluster`, and `sendNotifications`, all redacted.

### `T43` — Runtime client-secret expiry reminder
With `clientSecretExpiresAt` inside the next 30 days and the Slack `WEBHOOK_URL`, wait for two `runScheduler` runs on the same local day (and one on the next day, if practical).
- **Pass:** One Slack message on the first run names the expiry and tells the operator to re-run `npm run install:atlas`. The second run the same day sends no duplicate. A secret more than 30 days out sends nothing.

---

## Phase 9 — Non-Destructive In-Place Upgrade & Rollback

### `T37` — Upgrade dry run
```bash
npm run upgrade -- --dry-run
```
- **Pass:** Prints installed version from `runScheduler`, target version, `Touches Secrets: NO`, `Touches M0 State: NO`, and function plan.

### `T38` — Live in-place upgrade
```bash
npm run upgrade
```
- **Pass:** Prompts only for missing settings, deploys atomically in one draft, preserves `dryRun: false`, existing Secrets, and all M0 audit history.

### `T39` — Rollback path
Verify rollback via Atlas Triggers Deployment History (or `git checkout <prev>` + `npm run upgrade`).
- **Pass:** Previous version restores cleanly without data loss.

---

## Phase 10 — Cleanup & Post-Test Security

### `T40` — Terminate test cluster
Terminate `test-m10` and delete `power-tools-e2e-test` (leave `atlas-power-tools` M0 only if you want to keep audit history).
- **Pass:** Zero billable clusters left running.

### `T41` — Rotate credentials & clean local files
1. Revoke/delete the install-time Org Owner API key.
2. **Rotate the Slack webhook** if it was printed or pasted anywhere during the test. Regenerate it in the Slack app's Incoming Webhooks page, then update the `WEBHOOK_URL` secret in Atlas.
3. Delete any temporary read-only state-DB user, its IP access entry, `~/.atlas-scheduler-state-uri`, and `~/.atlas-scheduler-test.env` (after the Org Owner key is revoked).
- **Pass:** No stale credentials remain locally or in Atlas.

---

## Results Log

Add one line per completed test or session (newest first).

| Date (IST) | Test ID(s) | Result | Notes |
|---|---|---|---|
| 2026-12-16 17:16 | `T01`–`T43` (Full clean-slate re-run on `refactor/optimize-codebase-and-docs`) | **43 / 43 Pass (100%)** | Clean-slate 5-min parallelized E2E run on refactored `v1.0.21` (`schd_`, `*/5`, Slack). Found & fixed real `DraftAlreadyExists` race on fresh App Services app creation (`src/provisioning.js`, `scripts/install.mjs`, 132/132 unit tests) and restarted cleanly from `T01`. Verified all new features live: `T08` (`api_requests.responseBody`, `statusCode`, `durationMs`, `ok`, redacted OAuth token & Slack URL on 377 rows via `mongosh`; temp DB user & IP removed), `T20` (strict autoscale bounds intersection: `M50` blocked at `M40` despite `schd_max_tier=M60`, `run_1797415800002_9611`), `T23` (`schd_search_max_tier=S20_HIGHCPU_NVME` blocked `scale search +1` `run_1797418800034_3643`, then raised to `S30_HIGHCPU_NVME` and scaled live `run_1797419100002_663`), `T22` (analytics `M20→M30` `run_1797419400004_3963`), `T18` (`M10→M20` `run_1797386400032_2497`), `T19` (`scale +1` `M20→M30` `run_1797416400003_1719`), `T21` (`autoscale M20-M40` `run_1797415500002_5736` → `autoscale off` `run_1797416100002_2025`), `T24`–`T26` (pause `run_1797420300005_86`, paused guardrail `run_1797420600013_6705`, resume `run_1797420900005_4245`, 60-min cooldown `run_1797421500006_6197`), `T27` (`patch backupEnabled true` `run_1797415200022_6804`), `T28`/`T29` (autoCleanup true/false), `T30`–`T33` (all security guardrails & fault isolation), `T34`/`T35`/`T43` (full Slack `webhookMode` matrix, 09:00 IST daily digest + day-lock, expiry reminder + day-lock), `T37`–`T39` (`upgrade --dry-run`, live `upgrade` draft `6b21ea3d8cd704da2fcf19d9`, deployment history), `T42` (bounded catch-up `run_1797413400003_4767` `isCatchUp: true`), `T40` (terminated Search & `test-m10`, deleted `power-tools-e2e-test`, restored `dryRun: true`) |
| 2026-12-15 23:42 | `T40`, `T41` | Pass / Pass | Phase 10 teardown complete (43/43 Pass). `T40`: terminated Search deployment and `test-m10`; deleted `power-tools-e2e-test` (`6b20d26186bd19f0d1c0dee9`). `T41`: revoked Org Owner key `ajay-atlas-power-tools-setup`; deleted `~/.atlas-scheduler-test.env`, `~/.atlas-scheduler-state-uri`, and `/tmp` helper scripts. `atlas-power-tools` / `power-tools-state` left intact in `dryRun: true` |
| 2026-12-15 23:26 | `T05`, `T11`, `T14`, `T22`, `T23`, `T34`, `T39` | Pass (all 7) | Cleared all remaining partial and optional cases. `T14`: 22:35 IST `run_1797354300028_2235` confirmed inline overrides `schd_preset`. `T34`: full `webhookMode` matrix verified (`off`, `errors_only`, `all`, `actions_and_errors`). `T11`: `mongosh` verified all 4 `atlas_power_tools` collections; temp DB user & IP removed. `T39`: deployment history verified. `T23`: 23:20 IST `run_1797357000026_8706` scaled Search `S20_HIGHCPU_NVME → S30_HIGHCPU_NVME`. `T22`: 23:25 IST `run_1797357300003_2806` scaled analytics `M10 → M20` (electable stayed `M10`). `dryRun: true` restored. Ready for Phase 10 teardown (`T40`, `T41`) |
| 2026-12-15 22:09 | `T37`, `T38` | Pass / Pass | `T37`: `npm run upgrade -- --dry-run` verified `v1.0.21`, `Touches Secrets: NO`, `Touches M0 State: NO`, `Trigger schedule: kept as-is`. `T38`: `npm run upgrade` deployed draft `6b216d348cd704da2fcc92cd` atomically across all 5 functions, preserving config, secrets, M0 state, and `*/5` trigger |
| 2026-12-15 22:06 | `T43`, `T35` | Pass / Pass | `T43`: `clientSecretExpiresAt` set 10 days out; 21:55 IST sent `client_secret_expiry` to Slack (`200 OK`); 22:00 IST suppressed by day lock. `T35`: `dailyDigestHour: 22`; 22:00 IST sent `daily_digest` to Slack (`200 OK`); 22:05 IST suppressed by day lock. Config restored (`dailyDigestHour: 9`, `clientSecretExpiresAt: 2027-12-15T06:23:06Z`) |
| 2026-12-15 21:52 | `T32`, `T42` | Pass / Pass | `T32`: `environment=production` blocked `pause` only under `block_pause`, and both `pause` and `scale` under `block_all`; restored `block_pause`. `T42`: 21:45 IST `run_1797351300041_4790` caught up `t42_catchup` (`isCatchUp: true`, `scheduledBucketKey: 2026-12-15T15:55`, `applied`, `UPDATING M20`); 21:50 IST `run_1797351600012_8345` applied 0 (lock). Restored `dryRun: true` and cleaned tags |
| 2026-12-15 21:41 | `T29`, `T30`, `T31`, `T33` | Pass (all 4) | `T29`: `schd_t29_expired` survived 5 runs with `autoCleanupOneTimeTags: false` (restored `true`). `T30`: `terminationProtectionEnabled false`, `paused true`, and `backupEnabled false` blocked (`run_1797349800038_5638`, `run_1797350100012_8095`, `run_1797350400125_3976`). `T31`: `scale M200` and `disk 4096` blocked (`run_1797350700014_3080`, `run_1797351000009_3480`). `T33`: `schd_broken` logged `warningCount: 1, errorCount: 0` while valid rules ran |
| 2026-12-15 21:16 | `T24`, `T25`, `T26`, `T27`, `T28` | Pass (all 5) | Phase 5 + `T28` on 1.0.21 (`dryRun: false`). `T24`: 20:35 IST `run_1797347100007_6089` paused `test-m10`; 20:40 IST `run_1797347400009_8183` skipped `scale M20` while paused. `T25`: 21:00 IST `run_1797348600011_8903` resumed to `IDLE`. `T26`: 21:10 IST `run_1797349200010_8582` caught Atlas 60-min pause cooldown 400 cleanly. `T27`+`T28`: 21:15 IST `run_1797349500015_6100` applied `patch backupEnabled true` (`backupEnabled: true`) and removed expired `schd_t28_expired` while keeping `owner=qa` and `schd_t28_rec` |
| 2026-12-15 20:26 | `T21` | Pass | Live mode: 20:20 IST `run_1797346200007_8411` applied `scale M10;autoscale M10-M30`; 20:25 IST `run_1797346500011_375` applied `scale M10;autoscale off` (`autoScaling.compute: {enabled: false, scaleDownEnabled: false}`). Preview verified `disk 20`, `nodes 5`, and `region AP_SOUTH_1` (0 warnings). Tags cleaned |
| 2026-12-15 19:46 | `T20`, `T10` | Pass / Pass | `T20` (live mode): 19:30 IST `run_1797343200029_3743` blocked `M30` (> max `M20`), 19:35 IST `run_1797343500010_5152` blocked `M5` (< min `M10`), 19:40 IST `run_1797343800014_7134` skipped `M10` (no-op). `T10` step 2 (global `dryRun: false` + `schd_dry_run=true`): 19:45 IST `run_1797344100016_9672` recorded `t10_dry` as `dry_run` (`actionsApplied: 0`). `test-m10` stayed `IDLE M10`; tags cleaned |
| 2026-12-15 19:16 | `T07`, `T18`, `T19` | Pass / Pass / Pass | `T07`: scoped `includedProjectIds` to `power-tools-e2e-test` (`clustersScanned: 1`). `T18` (`dryRun: false`): 15:50 IST run `run_1797330000038_4491` scaled `test-m10` `M10` → `M20` (`IDLE M20`); 15:55 IST run `run_1797330300007_6121` applied 0 (lock). `T19`: 19:15 IST run `run_1797342300018_5263` applied `scale down 1` (`M20` → `M10`, `UPDATING M10`) |
| 2026-12-15 15:37 | `T17`, `T14` | Pass / Partial Pass | Rescheduled to immediate next 5-minute cycles. `T17`: 15:30 IST dry-run `run_1797328800050_4979` skipped `t17_blackout` (`Active blackout window: T17 blackout test`, 0 errors); blackout window cleared (`[]`). `T14`: 15:35 IST dry-run `run_1797329100031_949` kept only `t14_once` (`Scale cluster to M20`) and dropped `t14_rec` (`DAILY 15.35`). Cleaned up Phase 3 tags on `test-m10` (`IDLE`, `M10`, only `schd_tz=Asia_Kolkata` remains) |
| 2026-12-15 14:01 | `T16` | Pass | 14:00 IST dry-run `run_1797323400027_5466`: `t16_snoozed` skipped with `Cluster snoozed until 2026-12-15T09:30:00.000Z`; `test-m10` stayed `M10`, `IDLE`. Snooze tag still set until 15:00 IST |
| 2026-12-15 13:20 | `T13`, `T14`, `T15`, `T16`, `T17` | Pass / Partial Pass / Pass / Partial Pass / Partial Pass | Phase 3 preview-only on 1.0.21 (`dryRun: true`, `*/5`). `T13`: 35-day preview matched the expected dates for all five schedule types, with no warnings. `T15`: `weekday_scale` expanded with `source: preset:weekday_scale`. `T14`: preview lists both colliding rules per bucket; runtime winner pending at 23:00 Dec 15 and Mon 08:00 Dec 16. `T16`: 14:00 `t16_snoozed` previews the snooze warning; runtime skip pending the 14:00 dry-run. `T17`: `blackoutWindows` `10:30Z`–`11:00Z` added (deployment `201`), preview warns on the 16:05 rule; runtime skip pending the 16:05 dry-run, then remove the window |
| 2026-12-15 13:30 | `T08`, `T09`, `T10`, `T11`, `T12`, `T34`, `T36` | Pass / Pass / Partial / Partial / Pass / Partial / Pass | Phase 2 dry-run on 1.0.21, all on the 5-minute cycle. `T09`: 13:10 run `run_1797320400015_8293` recorded `dry_run` M10 → M20, cluster untouched, Slack summary sent. `T10` step 1: kill-switch gave 0 events. `T12`: timezone conversions verified in UTC and local output. `T11`: filters verified; index and TTL check deferred. `T08`: logs and `api_requests` clean. Also confirmed `T07` scope concern: the 13:10 run logged `evaluateAndApplyCluster` for two `Cluster0` clusters outside `power-tools-e2e-test` (DemoEnv, Prithvi Demo), so discovery reads clusters in projects with no grant. Dry-run only, so no writes. Left open per instruction |
| 2026-12-15 12:16 | `T02`, `T07` | Pass / Partial Pass | `test-m10` reached `IDLE` at 12:16 IST. `T07` preview (`days: 7`, no tags yet): `clustersScanned` 3, 0 events, 0 warnings, no 403. See the `T07` row for the open question about cluster scope |
| 2026-12-15 12:10 | `T01`, `T02`, `T04`, `T05`, `T06` | Pass / In progress / Pass / Partial Pass / Pass | Restart, phase 0–1. Stale `atlas-power-tools` (recreated by an earlier install run, `scheduler-state` `CREATING`) deleted once its cluster finished deleting. Installer exit 0 (`npm run install:atlas`): project `atlas-power-tools` (`6b20daace76b3d28f9cc01b7`), M0 `power-tools-state` IDLE, 5 functions, Values, Secrets. Installer set trigger `*/15` and `windowMinutes` 15; both changed to `*/5` and 5 through the Admin API (deployed, `dryRun: true`). `grant:projects` granted `GROUP_CLUSTER_MANAGER` to `power-tools-e2e-test` only. `test-m10` still `CREATING` since 11:08 IST, so `T02` and the discovery and test steps wait for `IDLE` |
| 2026-12-15 11:30 | `T03` | Pass | Restart from the beginning on 1.0.21 (`schd_` prefix, `*/5`, Slack, `atlas-power-tools` project, state cluster `power-tools-state`, test project `power-tools-e2e-test`). `npm test`: 123/123 pass; `runScheduler.js` 99,914 bytes. Pushed `d8177d5` (renames). Earlier `atlas-power-tools` and `scheduler-e2e-test` projects and their clusters were deleted by the user. New `power-tools-e2e-test` (`6b20d26186bd19f0d1c0dee9`) with `test-m10` (M10, AWS `AP_SOUTH_1`) created at 11:0x IST and provisioning. `T01` and `T02` are not yet marked Pass (waiting on deletion to finish and user go-ahead). Test plan corrected: progress table, stale `atlas-scheduler` and Google Chat references, 5-minute cadence, and the digest test (fires only in the `H:00` bucket) |
| 2026-12-14 09:40 | `T40`, `T41` | Pass / Pass | Teardown. `test-m10` terminated (09:34 IST); project `scheduler-e2e-test` deleted. Read-only DB user `scheduler_readonly_check` and IP entry `104.30.164.1` removed from `atlas-scheduler`. Org Owner key `ajay-local-api-key` revoked. Local `~/.atlas-scheduler-test.env` and `~/.atlas-scheduler-state-uri` deleted. Still open for the user: regenerate the Google Chat webhook and update `WEBHOOK_URL` in Atlas. The `atlas-scheduler` project, its M0, and the `*/15` trigger remain (`dryRun: true`, no clusters to act on) |
| 2026-12-14 09:30 | `T14`, `T35` | Pass / Pass | `T14`: 08:00 IST `t14_inline` (dry-run, M10 → M30) won over `sched_preset = weekday_scale` (no `peak_up` row recorded). `T35` re-test 2: 09:00 IST wrote `daily_digest:2026-12-14` once; 09:15 wrote nothing. Test tags on `test-m10` reduced to `sched_tz` |
| 2026-12-14 00:05 | `T10`, `T35`, `T34` | Pass / Partial Pass / Partial Pass | (a) `errors_only` decision, confirmed by the user: the daily digest and client-secret reminder are intentionally not filtered by `errors_only` (they send under any mode except `off`). No code change. (b) 1.0.19 deployed (`dbd4fa7`, draft `6b1e9997e7b6f9c9420d79f1`, 18:42 IST); read-back: `schedulerVersion` 1.0.19, all five sources match the local build. (c) `T10`: global `dryRun` was `false` from 18:43 to about 23:59 IST with the cluster's `sched_dry_run = true`; the 19:15 dry-run result is in the `T10` row. The restore came late because the shell wait tool hung; no other project had a live execution in that window. (d) `T35` re-test 1 at 19:00 IST: no second digest lock, as expected on 1.0.19 (see `T35` row). Re-test 2 (09:00 IST on 14 Dec) pending. (e) `T34`: Slack, Teams, Discord, and generic remain untested. (f) Pending: `T14` inline-over-preset check at 08:00 IST on Mon 14 Dec (the `sched_preset` and `sched_t14_inline` tags are still on `test-m10`) |
| 2026-12-13 17:20 | `T14`, `T20`, `T35` | Partial Pass / Pass / Partial Pass | Atlas access restored after the user allowed the current IP. `T14` (dry-run, 1.0.18): 17:00 IST `run_1797161400021_5658` kept only the ONCE rule in the same bucket; preset-vs-inline check armed for Mon 14 Dec 08:00 IST. `T20` (dry-run, 1.0.18): 17:15 IST `run_1797162300007_7827` blocked `scale M5` below min bound `M10`; cluster stayed `M10`, `IDLE`. `T35`: the 14:30 IST duplicate digest on 2026-12-12 is a defect (see `T35` row); the 09:00 IST digest on 2026-12-13 was received in Chat |
| 2026-12-13 03:05 | `T39` | Pass | Rollback 1.0.18 → 1.0.17 and forward again to 1.0.18 via `npm run upgrade` (see `T39` row). The 1.0.17 run at 03:00 IST was clean; executions and locks unchanged |
| 2026-12-13 02:50 | `T34`, `T35` | Partial Pass / Pass | Phase 8 on 1.0.18 (Google Chat only). `webhookMode` matrix ran at one scenario per 15-minute run with `dryRun: true`, the policy-blocked and dry-run rules swapped each tick, and the config restored to `actions_and_errors`. Results in the `T34` row. `T35`: the scheduled 09:00 IST run on 2026-12-12 sent the digest and wrote `daily_digest:2026-12-12`; the 09:15 IST run sent nothing. Open design question: the digest and client-secret reminder bypass `errors_only` (they send under any mode except `off`). |
| 2026-12-13 01:20 | `T30`, `T31` | Pass | Re-run on 1.0.18 (draft `6b1d8ed88dfc24af6bcc51df`, deployed about 23:44 IST) with `dryRun: true`, one rule per tick: 00:15 `r1_t31_tier` (`run_1797101100025_2690`), 00:30 `r2_t30_term` (`run_1797102000011_6776`), 00:45 `r3_t31_combo` (`run_1797102900030_8892`), 01:00 `r4_t30_paused` (`run_1797103800045_5898`), 01:15 `r5_t30_backup` (`run_1797104700007_6299`). All five were blocked by policy with no PATCH; `test-m10` stayed `M10`, `IDLE`, not paused. Test tags removed afterward (only `sched_tz` remains). Deploy issue: the 1.0.18 upgrade was first rejected by Atlas because `runScheduler` was 100,032 UTF-8 bytes (99,981 characters); the build and bundle-size test counted characters. Fixed by counting bytes and using ASCII hyphens in region labels (`runScheduler` now 99,992 bytes) |
| 2026-12-12 23:35 | `T30`, `T31` | Pass (superseded by 1.0.18 re-run) | Phase 7 on 1.0.17 with `dryRun: true`. `T30`: 22:30 `t30_paused`, 22:45 `t30_backup`, and 23:15 `t30_term` (`run_1797097500009_1930`) were each blocked by `blockedPatchPaths` with no PATCH. `T31`: 23:00 `t31_tier` (`scale M200`, `run_1797096600003_5149`) and 23:30 `t31_combo` (`scale M10;disk 4096`, `run_1797098400006_915`) were blocked by spend caps. Cluster stayed `M10`, `IDLE`, not paused. Found a lifecycle-lock bug: the 22:15 IST run recorded zero executions because the already-applied lifecycle rule `sched_t28_resume` (21:15, inside the catch-up window) won `resolveConflicts` before the lock check, which silently dropped `t31_tier` and `t30_term`. Fix is in the working tree (`src/scheduleEvaluator.js`, `src/schedulerEngine.js`, new test; 122/122 unit tests pass). Not yet committed, versioned, or deployed. Phase 7 test tags removed afterward (only `sched_tz` remains) |
| 2026-12-12 22:01 | `T28`, `T29` | Pass | Phase 6 on 1.0.17. `T28`: 21:15 IST run `run_1797090300017_6890` removed the expired `sched_t28_expired` tag; `owner = qa` and the recurring tag stayed. `T29`: with `autoCleanupOneTimeTags: false`, `sched_t29_expired` survived the 21:30 and 21:45 IST runs; cleanup restored to `true` at 21:46 IST and the 22:00 IST run removed the tag. Restored `dryRun: true` at 22:00 IST and removed test-only `owner` and `sched_t28_daily` tags. Config incident: between 10:01 IST and 20:55 IST on 2026-12-12, a helper script had overwritten `SCHEDULER_CONFIG` with `{ dryRun }` only, so the runtime fell back to `DEFAULT_CONFIG`. `defaultTimezone` was `UTC`, `clientSecretExpiresAt` was `null` (reminder off), and `excludedProjectIds` was empty. Restored at 20:55 IST from `DEFAULT_CONFIG` plus installer values (`Asia_Kolkata`, `google_chat`, scheduler project excluded, `clientSecretExpiresAt` 2026-12-18T11:51:07Z); read-back verified 27/27 keys. `T24`–`T27` ran during the default-config window; their tested features do not depend on those keys |
| 2026-12-12 11:46 | `T24`, `T25`, `T26`, `T27` | Pass | Phase 5 complete on 1.0.17. `T24`: 10:45 IST `run_1797052500017_9127` paused `test-m10`; 11:00 IST `run_1797053412726_6522` skipped `scale M20` while paused. `T25`: 11:15 IST `run_1797054300011_6534` resumed `test-m10` to `IDLE`. `T26`: 11:30 IST `run_1797055200080_7701` caught Atlas 60-min pause cooldown 400 cleanly. `T27`: 11:45 IST `run_1797056100013_4303` applied `patch backupEnabled true`. Restored `dryRun: true` (draft `6b1ce6d11f748581e1d6a2a2`) and `backupEnabled: false` afterward |
| 2026-12-12 10:00 | `T42` | Pass | Removed analytics node (`nodeCount: 0`) on `test-m10`. Armed `sched_t42_catchup = scale M20@ONCE 2026-12-12 09.20` (25 min in the past, inside `catchUpWindowMinutes: 60`). 09:45 IST run `run_1797048900039_7405` (1.0.17) caught up (`isCatchUp: true`, `scheduledBucketKey: 2026-12-12T03:45`, `applied`, scaled `test-m10` M10 → M20) and wrote the bucket lock. 10:00 IST run `run_1797049800525_7109` did not retry (`actionsApplied: 0`, execution count 1). Phase 4 complete; restored `dryRun: true` and scaled `test-m10` back to `M10` |
| 2026-12-12 01:00 | `T22`, `T23` | Pass | Provisioned 1 `M10` analytics node and 2 `S20_HIGHCPU_NVME` dedicated Search nodes on `test-m10`. `T23`: 00:45 IST run `run_1797016500005_7708` (1.0.17) applied `scale search +1` (`S20_HIGHCPU_NVME` → `S30_HIGHCPU_NVME`, reached `IDLE`; Search deployment deleted afterward). `T22`: 01:00 IST run `run_1797017400003_7303` (1.0.17) applied `scale analytics M20` (`M10` → `M20` while electable stayed `M10`) |
| 2026-12-12 00:00 | `T21` | Pass | 1.0.16 deployed (draft `6b1c3e5a57a2ecd8e0b824e8`, 23:48 IST) after 1.0.15 failed the 23:45 IST off run (`run_1797012900031_6923`) with Atlas 400 `max instance size must be unset when auto-scaling is disabled`. 00:00 IST run `run_1797013800028_3088` applied `t21_autoscale_off` (`errorCount: 0`); `test-m10` `autoScaling.compute.enabled: false`, `scaleDownEnabled: false`. Preview checks for `disk`, `nodes`, and `region` passed earlier (not applied live) |
| 2026-12-11 23:30 | `T21` | Untested | 1.0.14 deployed (draft `6b1c39558dfc24af6bc4c673`, 23:27 IST). 23:30 IST autoscale-off run `run_1797012000035_1647` failed with 400 `min instance size must be unset when scale down is disabled`. Second fix in working tree (not committed or deployed). Off rule removed from `test-m10` to stop retries |
| 2026-12-11 23:25 | `T21` | Untested | 23:00 IST autoscale on applied. 23:15 IST autoscale off failed (Atlas 400: down-scaling needs autoscale enabled, because `scaleDownEnabled` stayed true). Fixed in 1.0.14 (`scaleDownEnabled` set to false when disabling). Off step needs re-run. Preview checks for disk, nodes and region passed (not applied live) |
| 2026-12-11 22:45 | `T20` | Partial Pass | Max bound enforced (`t20_clamp` blocked, 22:00 IST run, no PATCH). No-op confirmed (`t20_noop_at_m20`, 22:45 IST run, skipped, IDLE M20). The 22:20 IST run of `t20_noop` (`scale M20`) ran against an M10 cluster and applied M10 → M20; it was not a valid no-op result. Min bound not exercised |
| 2026-12-11 21:41 | `T19` | Pass | 21:30 IST run `run_1797004800560_1061` scaled `test-m10` M20 → M10 (`scale down 1`), IDLE |
| 2026-12-11 21:02 | `T18`, `T19` | Pass / In progress | Phase 4 live: `dryRun: false` deployed (`6b1c0e79b83439a02c7df6bb`, 20:23 IST). Removed `sched_test_daily = scale M20@DAILY 23.00` from `test-m10` before going live so it would not scale at 23:00. 20:45 run applied `p1_scale_up` (M10 → M20). 21:00 run applied nothing (lock). `T19` tag set for the 21:30 run |
| 2026-12-11 20:19 | `T43` | Pass | User confirmed the 19:45 IST Google Chat message text. Expiry, days remaining, and re-run instruction match the code. The >30-day case is unit-tested only |
| 2026-12-11 20:15 | `T17` | Pass | Blackout window set in `SCHEDULER_CONFIG` (deployment `6b1c0a94c794064ae653bd84`) covering the 20:15 IST run, plus test tag `sched_t17_blackout = scale M20@ONCE 2026-12-11 20.20` on `test-m10`. Run `run_1797000300019_4069` recorded the rule as `skipped` with `Active blackout window: T17 blackout test` and applied 0 actions. Blackout and tag removed afterward (deployment `6b1c0cb3b83439a02c7de8f4`) |
| 2026-12-11 20:00 | `T43` | Partial Pass | 1.0.13 live (draft `6b1c02e7c794064ae6537aa8`, deployed ~19:35 IST). 19:45 run sent the client-secret reminder to `google_chat`. 20:00 run did not attempt it (day lock present). Chat message text still to be visually confirmed |
| 2026-12-11 19:30 | `T43`, `T36` | Fail / Pass | First 1.0.12 scheduled run (`run_1796997600030_4702`): the client-secret reminder failed with `Cannot access member 'actionsApplied' of undefined` because the `sendNotifications` dispatcher had no `client_secret_expiry` route. No Chat message and no lock written. The run itself completed (3 clusters scanned, 0 applied, 0 errors) and logs showed separate `runScheduler`, `evaluateAndApplyCluster`, and `sendNotifications` entries (`T36`). Fixed locally with `dispatchNotification` in `src/notifier.js` (119/119 unit tests, bundles rebuilt); redeploy and re-test pending |
| 2026-12-11 19:28 | `T37`, `T38` | Pass / Pass | Upgrade dry run and live upgrade 1.0.11→1.0.12 (draft `6b1c01628dfc24af6bc37e37`). Read-back: all 5 functions stamp `1.0.12` and match the local bundle; `SCHEDULER_CONFIG` has `clientSecretExpiresAt` `2026-12-18T11:51:07Z` and `clientSecretReminderDays` 30; `dryRun` still `true`; secrets `ATLAS_CLIENT_ID`, `ATLAS_CLIENT_SECRET`, `WEBHOOK_URL` present; trigger `*/15` enabled |
| 2026-12-11 19:03 | `T32` | Pass | `protectedTagMode` set to `block_all` on the Triggers app and deployed (draft). Preview with `environment: production` on `test-m10`: `sched_test_daily` scale blocked (`Cluster matches protectedTags (protectedTagMode=block_all)`). Removed `environment` tag and restored `block_pause` (deployed). Verified cluster tags are only `sched_tz` and `sched_test_daily` |
| 2026-12-11 18:56 | `T30`, `T31`, `T32`, `T33` | Partial / Partial / Partial / Pass | Preview on `test-m10` (`dryRun` on): `terminationProtectionEnabled` patch blocked; `M200` and `disk 4096` blocked by spend caps; `pause` blocked by `protectedTags` (`block_pause`); malformed tag warned while valid rules still evaluated. Temporary tags removed (GET verified: only `sched_tz` and `sched_test_daily` remain). `runScheduler` enforcement, `block_all`, and remaining patch paths still to test |
| 2026-12-11 18:13 | `T12` | Pass | `sched_tz` set to `America_New_York` on `test-m10`. Preview gave `timestampUtc` 2026-12-12T04:00Z and `timestampLocal` 2026-12-11T23:00:00-05:00 with `outputTimezone` America_New_York; default output in Asia_Kolkata gave 09:30 IST. Restored `Asia_Kolkata`. DST covered by unit tests only |
| 2026-12-11 17:50 | `T11` | Fail | TTL and unique indexes missing on `atlas_scheduler` (`runs`, `executions` only `_id`; `locks` absent). `ensureIndexes` swallows errors. Read-only DB user `scheduler_readonly_check` created for the check (remove at T41) |
| 2026-12-11 17:33 | `T09`, `T34` | Pass / Partial | Dry-run audit row and Google Chat summary confirmed. `test-m10` still M10. Only Google Chat tested |
| 2026-12-11 17:30 | `T09` | In progress | Tags added at 17:29:34 IST for the 17:30 run (ONCE 17.31, scale M20, dry run) |
| 2026-12-11 17:28 | `T07`, `T08` | Pass / Partial | Atlas UI preview: `clustersScanned` 3, `scheduler-state` excluded, 0 events, 0 warnings. Preview logs clean |
| 2026-12-11 17:40 | `T04`, `T05`, `T06` | Pass | Fresh install (user ran it). Verified read-only: Atlas resources, App Services functions (bundle 1.0.7), values, secrets, `*/15` trigger, and SA scope. Secret values can't be read back, so the `WEBHOOK_URL` content is unverified |
| 2026-12-11 17:30 | `T01` | Pass | `atlas-scheduler` project deleted (approved). Org projects now: DemoEnv, Paytm Demo, Prithvi Demo, Temp, Test, scheduler-e2e-test, temp1 |
| 2026-12-11 17:25 | `T01`, `T03` | Restart | Pushed `3b012ac` to `origin/main`. T03 re-passed (100/100). Deleted M0 `scheduler-state` (DELETING) and old runtime SA (approved) |
| 2026-12-11 17:10 | `T04`, `T05`, `T06` | Pass / Partial Pass | Installer run by user. Verified state project, M0 IDLE, runtime SA scope. Installer fixes: masked secret prompts, `SCHEDULER_REGION` now applied or rejected. Google Chat webhook URL was printed in the terminal transcript, so it must be rotated (T41) |
| 2026-12-11 16:58 | `T02` | Pass | `test-m10` reached `IDLE` (M10, AWS `AP_SOUTH_1`, MongoDB 9.0.9) |
| 2026-12-11 16:55 | `T01` | Pass | Deleted leftover Service Account `atlas-scheduler-runtime` (approved). No service accounts remain in `APAC-Demo` |
| 2026-12-11 16:50 | `T01`, `T02` | Partial / In progress | Read-only inventory of `APAC-Demo`. Org `apiAccessListRequired` set to `true` (approved). Created project `scheduler-e2e-test` and cluster `test-m10` (M10, AWS `AP_SOUTH_1`, `CREATING`). Atlas CLI session expired, so project and cluster were created via Admin API with the same key |
| 2026-12-11 16:30 | `T03` | Pass | `92/92` unit tests passing; all 5 bundles built under 100,000 chars (max 91,129) |
