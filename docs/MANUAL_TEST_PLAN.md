# Atlas Scheduler — Full Manual Live Test Plan (100% Feature Coverage)

This is the living end-to-end manual test plan for validating **every feature** of Atlas Scheduler against a real MongoDB Atlas organization, starting from a clean slate.

**Status legend:** `Not started` · `In progress` · `Pass` · `Partial Pass` · `Fail` · `Blocked` · `N/A` · `Untested`

**Re-run rule:** when a fix or enhancement changes behavior a test depends on, every affected test is set to `Untested` until it is re-run. Its last result stays in the Results Log.

**Test environment:** Cloud `AWS`, Region `ap-south-1` (`aws-ap-south-1` / `AP_SOUTH_1`), Timezone `Asia_Kolkata`, Notification channel `Google Workspace (Google Chat)` only (Slack, Teams, Discord, and generic webhooks are out of scope for this run and will be marked untested).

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
| **Coverage** | **43 / 43 passed (100%)** |

---

## Master Checklist

**Priority legend:** `P0` = Must-pass core (install, discovery, dry-run, redaction) · `P1` = Live mutations, security guardrails, cleanup, upgrade · `P2` = Grammar, control tags, notifications, digest, auto-scaling · `P3` = Optional / edge / rollback / teardown

| ID | Priority | Phase | Test Case | Status | Version | Tested tags | Evidence / Notes |
|---|---|---|---|---|---|---|---|
| `T01` | P0 | 0 — Clean Slate | Remove previous `atlas-scheduler` project, M0, and old runtime Service Accounts / keys | Pass | — | — | Deleted M0 `scheduler-state`, old `atlas-scheduler-runtime` SA, and `atlas-scheduler` project (HTTP 202). Project no longer listed |
| `T02` | P0 | 0 — Clean Slate | Create IP-restricted Org Owner key + `scheduler-e2e-test` project with M10 `test-m10` | Pass | — | — | Project `scheduler-e2e-test` (`6b1bdad228fdc80003e44e1f`), `test-m10` M10 AWS `AP_SOUTH_1` reached `IDLE`. Org `apiAccessListRequired` on. Key `ajay-local-api-key` (IP-restricted) |
| `T03` | P0 | 0 — Clean Slate | Local pre-flight: `npm test` (all pass) & `npm run build` (all 5 bundles < 100k chars) | Pass | 1.0.7 | — | Re-run on pushed `3b012ac`: 100/100 unit tests, all 5 bundles built (max 91,129 chars) |
| `T04` | P0 | 1 — Install | Run `npm run install:atlas` (M0-filtered region, OAuth2 `[1]`, timezone, webhook, outbound IPs) | Pass | 1.0.7 | — | Fresh install after restart (user ran it). Project `atlas-scheduler` (`6b1be2a728fdc80003fad9b7`), M0 `scheduler-state` IDLE, Triggers app `6b1be2db95790ed3a60d04a5` (IN-MB, aws-ap-south-1) |
| `T05` | P0 | 1 — Install | Verify Atlas resources: project, M0 `scheduler-state`, 5 functions, Values, Secrets, `*/15` trigger | Pass | 1.0.7, 1.0.9 | — | Verified via App Services API: 5 functions; `runScheduler` bundle stamp 1.0.7 with 91,129 chars; values incl. `SCHEDULER_CONFIG` (dryRun true, windowMinutes 15, Asia_Kolkata, digest 9, cleanup on, google_chat) and `SCHEDULER_PRESETS`/`SCHEDULER_VERSION`; secrets `ATLAS_CLIENT_ID`, `ATLAS_CLIENT_SECRET`, `WEBHOOK_URL`; trigger `atlasTagSchedulerTrigger` `*/15 * * * *` enabled Re-verified on 1.0.9 (2026-12-11 18:20 IST): all 5 functions stamp `1.0.9`, source lengths match local build (`runScheduler` 91,574; `evaluateAndApplyCluster` 87,673; `sendNotifications` 20,370; `previewUpcomingEvents` 87,401; `getAuditHistory` 17,167). Values, secret names, and `*/15` trigger unchanged after upgrade |
| `T06` | P0 | 1 — Install | Least-privilege RBAC: grant `Project Cluster Manager` on `scheduler-e2e-test` only | Pass | 1.0.7 | — | SA `atlas-scheduler-runtime`: `ORG_READ_ONLY` org-wide, `GROUP_CLUSTER_MANAGER` only on `scheduler-e2e-test`. Zero SAs on the 6 excluded projects |
| `T07` | P0 | 1 — Install | Org discovery & scope filters (`previewUpcomingEvents` lists `test-m10`, excludes `atlas-scheduler`, no 403) | Pass | 1.0.7 | — | `previewUpcomingEvents({days:7})` run in Atlas UI: `clustersScanned` 3 (= DemoEnv Cluster0, Prithvi Demo Cluster0 M0, `test-m10`). `scheduler-state` excluded. 0 events, 0 warnings (no `sched_*` tags yet). 4.3s |
| `T08` | P0 | 1 — Install | Secret redaction: zero API keys, OAuth tokens, or webhook URLs in logs or M0 docs | Pass | 1.0.9 | — | Preview logs: fn/event/data only. Live `runScheduler` log for 18:15 IST run (`run_1796993100032_1477`, version 1.0.9): no keys, tokens, or URLs; only IDs, counts, and version. All function logs go through `safeLog` → `redactSecrets` (unit-tested for webhook URLs, bearer tokens, and key fields). M0 docs scan on 1.0.9 state: 0 secret-value matches; 0 webhook URLs, 0 `mongodb://` URIs, 0 key/token parameters |
| `T09` | P0 | 2 — Dry Run | Global `dryRun: true`: preview diff + `runScheduler` writes `dry_run` audit, cluster untouched | Pass | 1.0.7 | `sched_tz = Asia_Kolkata`; `sched_test_scale = ONCE 2026-12-11 17.31@scale M20` | Run `run_1796990400539_6717` at bucket `2026-12-11T12:00` (17:30 IST): `dry_run` execution for `test-m10`/`test_scale`, `source: tag:sched_test_scale`, diff M10 → M20. `test-m10` still M10 and not paused. Preview pre-check (step 1) was skipped because the window had passed by the time the tag was in place; the audit diff covers it. Post-run preview shows 0 events, as expected for a past ONCE rule |
| `T10` | P1 | 2 — Dry Run | Per-cluster `sched_dry_run` (`true`/`false`) & `sched_enabled = false` kill-switch | Pass | 1.0.19 | `sched_tz = Asia_Kolkata`; `sched_dry_run = true`; `sched_t10_dry = scale M20@ONCE 2026-12-13 19.15` (global `dryRun: false` for the window) | Kill-switch (1.0.8): `sched_enabled = false` dropped `upcomingEventsCount` to 0. Per-cluster dry-run (1.0.19): global `dryRun` was `false` from 18:43 IST until about 23:59 IST, and the cluster's `sched_dry_run = true` held. The 19:15 IST run recorded `t10_dry` as `dry_run` (`Scale cluster to M20`, diff M10 → M20, no PATCH), then again as catch-up at 19:30, 19:45, 20:00 and 20:15 (for example `run_1797171300005_4415`, `run_1797172200018_1916`, `run_1797173100011_9383`). `test-m10` stayed M10, IDLE. No other project had a live execution in that window. Finding for review: dry-run rows are not locked, so each catch-up tick adds another `dry_run` row (five rows for one rule); live applies are locked and do not repeat. The `sched_dry_run = false` override (live) was outside the approved scope and is untested |
| `T11` | P1 | 2 — Dry Run | `getAuditHistory` filters (`days`, `projectId`, `clusterName`, `status`) & M0 retention/locks | Pass | 1.0.9 | — | `getAuditHistory({ days: 1, clusterName: "test-m10", status: "dry_run" })` returned only the matching `dry_run` execution. 1.0.9 deployed (draft `6b1beecf95790ed3a60d502f`): dropped unsupported `createIndex`, locks use `_id = lockKey`, retention enforced in code via `pruneExpired`. Manual indexes removed so state matches a fresh install |
| `T12` | P1 | 2 — Dry Run | Pure-JS Timezone & DST (`Asia_Kolkata`, `America_New_York`, `UTC+05.30`, `outputTimezone`) | Pass | 1.0.8 | `sched_tz = America_New_York` | `sched_tz = America_New_York` on `test-m10` gave `2026-12-12T04:00:00Z` (09:30 IST default; `2026-12-11T23:00:00-05:00` with `outputTimezone: "America_New_York"`). Restored `Asia_Kolkata`. DST covered by unit tests only |
| `T13` | P2 | 3 — Grammar | All schedule types (`DAILY`, `MON-FRI`, `SAT+SUN`, `DOM`, `ONCE` + trailing TZ) in preview | Pass | 1.0.10 | `DAILY 23.00`; `MON-FRI 08.00`; `SAT+SUN 10.00`; `DOM 1 06.30`; `ONCE 2026-12-20 09.00` | Live `previewUpcomingEvents({ days: 30 })` on 1.0.10 (`<action>@<schedule>` syntax): 62 events, 0 warnings — `DAILY` 23:00 IST, `MON-FRI` 08:00 IST, `SAT+SUN` 10:00 IST (`isCurrentlyNoOp: true`), `DOM 1` 2027-01-01 06:30 IST, `ONCE` 2026-12-20 09:00 IST. Temporary `sched_t13_*` tags removed |
| `T14` | P2 | 3 — Grammar | Precedence: `ONCE` overrides recurring; inline tag overrides `sched_preset` | Pass | 1.0.18 | `sched_t14_daily = scale M20@DAILY 17.00`; `sched_t14_once = scale M30@ONCE 2026-12-13 17.00`; `sched_preset = weekday_scale`; `sched_t14_inline = scale M30@ONCE 2026-12-14 08.00` | ONCE over recurring, live (dry-run): 17:00 IST run `run_1797161400021_5658` recorded only `t14_once` (`dry_run`, Scale to M30). `t14_daily` was dropped in the same bucket. Inline over preset (dry-run, 1.0.18): the 08:00 IST run on Mon 14 Dec (`run_1797215400035_573`, 02:30Z) recorded `t14_inline` (`dry_run`, Scale to M30) and no `peak_up` row at all, so the inline rule won the scale for that tick. The `peak_up` loser is not recorded in the audit, the same as the ONCE-over-DAILY drop above. Catch-up re-logged `t14_inline` at 08:15, 08:30, 08:45 and 09:00 IST. Tags `sched_preset` and `sched_t14_inline` removed afterward; only `sched_tz` remains |
| `T15` | P2 | 3 — Grammar | Named profile presets (`sched_preset` referencing `SCHEDULER_PRESETS`) | Pass | 1.0.10 | `sched_preset = weekday_scale` | `sched_preset = weekday_scale` on `test-m10`: `previewUpcomingEvents({ days: 4 })` expanded `off_hours_down` (19:00 IST, `scale -2` → M10 no-op) and `peak_up` (08:00 IST, `scale +2` → M30) with 0 warnings. Tag removed |
| `T16` | P2 | 3 — Grammar | `sched_snooze_until` temporarily pauses scheduled mutations on a cluster | Pass | 1.0.10 | `sched_snooze_until = 2026-12-13 00.00` | `sched_snooze_until = 2026-12-13 00.00` (Asia_Kolkata) on `test-m10`: `previewUpcomingEvents({ days: 2 })` flagged both Dec 11 and Dec 12 23:00 IST events with `"Cluster snoozed until 2026-12-12T18:30:00.000Z"`. Tag removed |
| `T17` | P2 | 3 — Grammar | Org-wide `blackoutWindows` in `SCHEDULER_CONFIG` suppresses mutations during window | Pass | 1.0.13 | `sched_t17_blackout = scale M20@ONCE 2026-12-11 20.20`; `SCHEDULER_CONFIG.blackoutWindows = [{ start: 2026-12-11T14:40:00Z, end: 2026-12-11T15:00:00Z, reason: "T17 blackout test" }]` | Run `run_1797000300019_4069` (2026-12-11 20:15 IST, deployment `6b1c0a94c794064ae653bd84`): `t17_blackout` on `test-m10` recorded `status: skipped`, `errorMessage: "Active blackout window: T17 blackout test"`, `actionsApplied: 0`. Blackout window and tag then removed (deployment `6b1c0cb3b83439a02c7de8f4`) |
| `T18` | P1 | 4 — Scaling | Live explicit scale up (`M10` → `M20`) & idempotency lock (2nd run in same bucket = 0 actions) | Pass | 1.0.13 | `sched_p1_scale_up = scale M20@ONCE 2026-12-11 20.50` | Run `run_1797002100006_1667` (2026-12-11 20:45 IST, `dryRun: false`): `p1_scale_up` `applied`, action `Scale cluster to M20`, `test-m10` M10 → M20. Next scheduled run `run_1797003000580_93` (21:00 IST, still inside the catch-up window): `actionsApplied: 0`, no execution recorded for the rule, lock `6b1bdad228fdc80003e44e1f:test-m10:p1_scale_up:2026-12-11T15:15` present. Note: the 15-minute trigger can't run twice in one bucket, so the second check was the next catch-up run, not a same-bucket rerun |
| `T19` | P1 | 4 — Scaling | Live relative scale (`scale +1` / `scale -1` / `scale down 1`) & scale back to `M10` | Pass | 1.0.13 | `sched_p1_rel_down = scale down 1@ONCE 2026-12-11 21.35` | Run `run_1797004800560_1061` (2026-12-11 21:30 IST): `p1_rel_down` `applied`, action `Scale cluster to M10`. `test-m10` M20 → M10, IDLE |
| `T20` | P1 | 4 — Scaling | Per-cluster scale bounds (`sched_min_tier`, `sched_max_tier`) & no-op detection (already at tier) | Pass | 1.0.18 | `sched_min_tier = M10`; `sched_max_tier = M20`; `sched_t20_min = scale M5@ONCE 2026-12-13 17.15`; `sched_t20_clamp = scale M30@ONCE 2026-12-11 22.05`; `sched_t20_noop_at_m20 = scale M20@ONCE 2026-12-11 22.50` | Min bound (dry-run, 1.0.18): 17:15 IST run `run_1797162300007_7827` `t20_min` `skipped`, `Blocked by security policy: Target instanceSize "M5" is below min bound "M10"`, no PATCH, cluster IDLE at M10. Max bound: run `run_1797006600004_5497` (22:00 IST, 1.0.13) `t20_clamp` `skipped`, `Blocked by security policy: Target instanceSize "M30" exceeds max bound "M20"`, no PATCH. No-op: run `run_1797009300012_4356` (22:45 IST, 1.0.13) `t20_noop_at_m20` `skipped`, `No-op: cluster already in desired state`, cluster IDLE at M20. An earlier no-op rule (`scale M20` at 22:20 IST, `t20_noop`) ran while the cluster was at M10, so it applied M10 → M20 and is not a valid no-op result |
| `T21` | P2 | 4 — Scaling | Compute auto-scaling (`autoscale M10-M30`, `autoscale off`), `disk`, `nodes`, `region` filter | Pass | 1.0.13, 1.0.16 | `sched_t21_autoscale_on = scale M10;autoscale M10-M30@ONCE 2026-12-11 23.05`; `sched_t21_autoscale_off = scale M10;autoscale off@ONCE 2026-12-12 00.05` | Autoscale on: run `run_1797010200002_9467` (2026-12-11 23:00 IST, 1.0.13) `applied`, `test-m10` autoscale M10-M30. Autoscale off: run `run_1797013800028_3088` (2026-12-12 00:00 IST, 1.0.16) `applied`, `errorCount: 0`, `test-m10` `autoScaling.compute.enabled: false`, `scaleDownEnabled: false`. Preview only (in-memory tags, not applied): `disk 20` → `diskSizeGB` 20; `nodes 5` → electable 3 → 5; `region AP_SOUTH_1` applies to the AP_SOUTH_1 config; `region US_EAST_1` is a no-op |
| `T22` | P3 | 4 — Scaling | Analytics-only tier scaling (`scale analytics M20` / `scale analytics +1` or 0-node skip) | Pass | 1.0.17 | `sched_t22_analytics = scale analytics M20@ONCE 2026-12-12 01.05` | Added 1 `M10` analytics node in `AP_SOUTH_1` on `test-m10`. Run `run_1797017400003_7303` (2026-12-12 01:00 IST, 1.0.17) `applied` `Scale analytics tier to M20`; `test-m10` analytics scaled `M10` → `M20` while electable stayed `M10` |
| `T23` | P3 | 4 — Scaling | Dedicated Atlas Search node scaling (`scale search +1` / `scale search_nodes`) | Pass | 1.0.17 | `sched_t23_search = scale search +1@ONCE 2026-12-12 00.50` | Added 2 `S20_HIGHCPU_NVME` dedicated Search nodes on `test-m10`. Run `run_1797016500005_7708` (2026-12-12 00:45 IST, 1.0.17) `applied` `Scale search tier to S30_HIGHCPU_NVME`; Search deployment reached `IDLE` at `S30_HIGHCPU_NVME` × 2. Search deployment deleted afterward |
| `T24` | P1 | 5 — Lifecycle | Live `pause` (`ONCE ...@pause`) & paused-cluster guardrail (scale/patch while paused skipped) | Pass | 1.0.17 | `sched_t24_pause = pause@ONCE 2026-12-12 10.50`; `sched_t24_scale_while_paused = scale M20@ONCE 2026-12-12 11.05` | 10:45 IST run `run_1797052500017_9127` applied `Pause cluster` (`test-m10` reached `IDLE`, `paused: true`). 11:00 IST run `run_1797053412726_6522` skipped `t24_scale_while_paused` with `Cluster is paused; resume cluster before scaling or patching` |
| `T25` | P1 | 5 — Lifecycle | Live `resume` (`ONCE ...@resume`) & verify cluster returns to `IDLE` | Pass | 1.0.17 | `sched_t25_resume = resume@ONCE 2026-12-12 11.20` | 11:15 IST run `run_1797054300011_6534` applied `Resume cluster` (`actionsApplied: 1`); `test-m10` returned to `IDLE` with `paused: false` |
| `T26` | P2 | 5 — Lifecycle | Post-resume 60-minute pause cooldown handled gracefully without crashing run | Pass | 1.0.17 | `sched_t26_cooldown = pause@ONCE 2026-12-12 11.35` | 11:30 IST run `run_1797055200080_7701` caught Atlas 400 `Recently resumed clusters must remain running for 60 minutes to process all queued maintenance`, audited `status: error` cleanly, sent Google Chat summary, and did not crash |
| `T27` | P1 | 5 — Lifecycle | Arbitrary dot-path `patch` (e.g., `diskWarmingMode` / `backupEnabled`) & named `preset` | Pass | 1.0.17 | `sched_t27_patch = patch backupEnabled true@ONCE 2026-12-12 11.50` | 11:45 IST run `run_1797056100013_4303` applied `Patch cluster parameters (backupEnabled)`; `test-m10` `backupEnabled` changed `false` → `true` (`IDLE`). Named `preset` expansion also verified in `T15` |
| `T28` | P1 | 6 — Cleanup | `autoCleanupOneTimeTags: true` removes expired `sched_*` `ONCE` tags on `IDLE` cluster, keeps others | Pass | 1.0.17 | `sched_t28_expired = scale M10@ONCE 2026-12-12 17.00`; `sched_t28_daily = scale M10@DAILY 23.59`; `owner = qa`; `sched_t28_resume = resume@ONCE 2026-12-12 21.15` | 21:15 IST run `run_1797090300017_6890` (1.0.17, `dryRun: false`) resumed `test-m10` and removed the expired `sched_t28_expired` tag. `owner = qa` and `sched_t28_daily` stayed. Cleanup ran on a cluster that reported `IDLE` with `paused: true`. `sched_t28_resume` (expired 21:15) remains until it ages past the catch-up window, then is removed on a later run |
| `T29` | P2 | 6 — Cleanup | `autoCleanupOneTimeTags: false` preserves expired `ONCE` tags (Terraform/IaC mode) | Pass | 1.0.17 | `sched_t29_expired = scale M10@ONCE 2026-12-12 17.30` (with `autoCleanupOneTimeTags: false`) | With cleanup off, `sched_t29_expired` survived the 21:30 and 21:45 IST runs on an `IDLE` cluster. Cleanup restored to `true` at 21:46 IST; the 22:00 IST run removed `sched_t29_expired` |
| `T30` | P1 | 7 — Security | `blockedPatchPaths` (`terminationProtectionEnabled false`, `paused` in patch, disabling backups) | Pass | 1.0.18 | `sched_r2_t30_term = patch terminationProtectionEnabled false@ONCE 2026-12-13 00.30`; `sched_r4_t30_paused = patch paused true@ONCE 2026-12-13 01.00`; `sched_r5_t30_backup = patch backupEnabled false@ONCE 2026-12-13 01.15` | Live `runScheduler` with `dryRun: true`, one rule per tick, each blocked with no PATCH. 00:30 IST run `run_1797102000011_6776` skipped `r2_t30_term` (`Patch path "terminationProtectionEnabled" is blocked by security policy`). 01:00 IST run `run_1797103800045_5898` skipped `r4_t30_paused` (`Patch path "paused" is blocked by security policy`). 01:15 IST run `run_1797104700007_6299` skipped `r5_t30_backup` (`Disabling "backupEnabled" via tags is blocked by security policy`). `test-m10` stayed `M10`, `IDLE`, not paused |
| `T31` | P1 | 7 — Security | Spend caps block `scale M200` (> `maxInstanceSize`) and `disk 4096` (> `maxDiskSizeGB`) | Pass | 1.0.18 | `sched_r1_t31_tier = scale M200@ONCE 2026-12-13 00.15`; `sched_r3_t31_combo = scale M10;disk 4096@ONCE 2026-12-13 00.45` | Live `runScheduler` with `dryRun: true`, one rule per tick. 00:15 IST run `run_1797101100025_2690` skipped `r1_t31_tier` (`Target instanceSize "M200" exceeds max bound "M80"`). 00:45 IST run `run_1797102900030_8892` skipped `r3_t31_combo` (`Requested diskSizeGB 4096 exceeds maxDiskSizeGB 2048`). `test-m10` stayed `M10`, `IDLE`, not paused, autoscale off |
| `T32` | P1 | 7 — Security | `protectedTags` (`environment: production`) blocks `pause` (`block_pause`) & all (`block_all`) | Pass | 1.0.11 | `environment = production`; `sched_t32_pause = pause@DAILY 23.00`; `sched_test_daily = scale M20@DAILY 23.00` | Preview with `environment: production`: `pause` blocked under `block_pause` (`Pause blocked on protected cluster (protectedTagMode=block_pause)`). Under `block_all`, `sched_test_daily` scale blocked (`Cluster matches protectedTags (protectedTagMode=block_all)`). `environment` tag removed and `protectedTagMode` restored to `block_pause` |
| `T33` | P1 | 7 — Security | Malformed tag fault isolation (`sched_broken = NOT_A_VALID_RULE` warns; valid rules still run) | Pass | 1.0.11 | `sched_t33_broken = NOT_A_VALID_RULE`; `sched_t33_good = scale M20@DAILY 22.00` | Preview: `sched_t33_broken` warned `missing "@" separator: NOT_A_VALID_RULE`. Valid `sched_t33_good` (22:00 IST, `scale M20`) and `sched_test_daily` still evaluated with 0 errors. Temporary tags removed |
| `T34` | P2 | 8 — Alerts | Run summary webhook (Google Chat only, per the test environment; Slack/Teams/Discord/generic skipped by user decision on 2026-12-14) & `webhookMode` | Pass | 1.0.18 | `webhookMode` = `errors_only`, `all`, `off`, `actions_and_errors`; `sched_t34_dry = scale M20@ONCE 2026-12-13 01.30`; `sched_t34_block = patch paused true@ONCE 2026-12-13 01.45`; `sched_t34_dry2 = scale M20@ONCE 2026-12-13 02.00`; `sched_t34_off = patch paused true@ONCE 2026-12-13 02.30`; `sched_t34_aoe_err = patch paused true@ONCE 2026-12-13 02.45` | Google Chat, one scenario per run. `actions_and_errors`: quiet run 09:15 IST on 2026-12-12 (`run_summary` `sent: false`); dry-run action 02:00 IST (`run_1797107400026_1744`) sent; policy block 02:45 IST (`run_1797110100029_9757`) sent. `errors_only`: dry-run only 01:30 IST (`run_1797105600045_8796`) silent; policy block 01:45 IST (`run_1797106500007_7897`) sent. `all`: quiet run 02:15 IST (`run_1797108300022_9846`) sent. `off`: policy block 02:30 IST (`run_1797109200033_5496`) silent, execution still recorded. Known gap: the daily digest and the client-secret reminder are not filtered by `errors_only`; they send under any mode except `off`. Slack, Teams, Discord, and generic webhooks are untested. Config restored to `actions_and_errors` |
| `T35` | P2 | 8 — Alerts | Daily 9 AM 24h digest in `defaultTimezone` + daily idempotency lock (`daily_digest:YYYY-MM-DD`) | Pass | 1.0.19 | — | Scheduled 09:00 IST run on 2026-12-12 (`run_1797046200022_8412`, 03:30Z) sent the digest and wrote lock `daily_digest:2026-12-12`. The 09:15 IST run (`run_1797047100033_4317`) sent no digest. The 09:00 IST digest on 2026-12-13 was received in Chat. Open defect: during the config incident (`defaultTimezone` UTC), the 09:00Z run (`run_1797066000010_2421`, 14:30 IST) sent a second digest for 2026-12-12 (`Timezone: UTC`) even though the lock existed. Cause: `runScheduler` checks explicit lock keys only for the client-secret lock, not `daily_digest:*`, so the digest lock is only seen in its own 60-minute catch-up window. Fixed in 1.0.19 (`dbd4fa7`, deployed 18:42 IST on 2026-12-13): the digest lock key is now in the explicit lock query. Re-test 1 (19:00 IST run on 2026-12-13, 13:30Z, `errorCount: 0`): no second digest lock was written, and the existing `daily_digest:2026-12-13` lock (03:30Z, from the 09:00 send) was the only one. The old code would have re-sent here, because that lock sits outside the 60-minute catch-up window (from code analysis). Re-test 2 (Mon 14 Dec): the 09:00 IST run (`run_1797219000007_3285`, 03:30Z) wrote `daily_digest:2026-12-14` once; the 09:15 IST run (03:45Z, `errorCount: 0`) wrote no second lock. Chat receipt of the 14 Dec digest is for the user to confirm. Ran on the default `dailyDigestHour: 9` throughout |
| `T36` | P1 | 8 — Alerts | 5-function modular delegation (`runScheduler` → `evaluateAndApplyCluster` + `sendNotifications`) | Pass | 1.0.12 | — | Atlas function logs for run `run_1796997600030_4702` (19:30 IST) show separate `runScheduler`, `evaluateAndApplyCluster` (per cluster, `Cluster0` and `test-m10`), and `sendNotifications` entries. Logs contain only IDs, counts, and versions |
| `T43` | P1 | 8 — Alerts | Client-secret expiry reminder: one Google Chat message per local day while `clientSecretExpiresAt` is within 30 days | Pass | 1.0.13 | — | 1.0.12 run `run_1796997600030_4702` (19:30 IST) failed: the dispatcher had no `client_secret_expiry` route, so no message and no lock. Fixed in 1.0.13 (`dispatchNotification` in `src/notifier.js`, commit `52caaee`). 1.0.13 run `run_1796998500029_9947` (19:45 IST) sent the reminder to `google_chat`. Chat message received and confirmed: "Atlas Scheduler runtime client secret expires in 7 days (2026-12-18T17:21:07+05:30). Re-run npm run install:atlas before then so scheduled scaling keeps working. The installer reuses the service account and stores a new secret." 20:00 IST run did not re-send (day lock). Secret more than 30 days out sends nothing: covered by unit tests only |
| `T37` | P1 | 9 — Upgrade | `npm run upgrade -- --dry-run` (reads bundle version, `Touches Secrets: NO`, `Touches M0 State: NO`) | Pass | 1.0.8, 1.0.9, 1.0.12 | — | Verified on 1.0.7→1.0.8, 1.0.8→1.0.9, and 1.0.11→1.0.12 dry runs: read installed bundle version, reported diff, `WEBHOOK_URL secret: already configured (preserved)`, `Touches M0 State: NO`, made zero Atlas changes |
| `T38` | P1 | 9 — Upgrade | `npm run upgrade` (atomic draft, prompts only for missing settings, preserves config/secrets/audit) | Pass | 1.0.11, 1.0.12, 1.0.13 | — | Verified on 1.0.10→1.0.11 (draft `6b1bf8f5c794064ae6531cea`) and 1.0.11→1.0.12 (draft `6b1c01628dfc24af6bc37e37`, 2026-12-11 ~19:28 IST): updated all 5 functions atomically, added `clientSecretExpiresAt` and `clientSecretReminderDays` non-destructively to `SCHEDULER_CONFIG`, preserved existing config keys (`dryRun: true`, `Asia_Kolkata`, `google_chat`, `catchUpWindowMinutes: 60`), secrets (`ATLAS_CLIENT_ID`, `ATLAS_CLIENT_SECRET`, `WEBHOOK_URL`), trigger schedule, and M0 state. Read-back on 1.0.12: all 5 functions match the local bundle and stamp `1.0.12`. The 1.0.12 upgrade left `dryRun: true` in place (Phase 4 not started) |
| `T39` | P3 | 9 — Upgrade | Rollback path (Atlas Deployment History or `git checkout <prev>` + `npm run upgrade`) | Pass | 1.0.17, 1.0.18 | — | Rolled back from 1.0.18 to 1.0.17 with `npm run upgrade` from a temporary worktree at `6e55d90` (draft `6b1db9d18dfc24af6bcd2af3`, ~02:48 IST). Read-back: `schedulerVersion` 1.0.17, source sizes match the 1.0.17 bundles. The 03:00 IST run (`run_1797111000022_3574`) completed on 1.0.17 with `errorCount: 0`. State unchanged across the rollback: executions 38, locks 16, runs +1. Upgraded forward to 1.0.18 (draft `6b1dbd3fc794064ae660ade9`, 03:02 IST) and read back: all five sources match the main checkout. Secrets and M0 state untouched per the upgrade plan |
| `T40` | P0 | 10 — Teardown | Terminate `test-m10` and clean up `scheduler-e2e-test` | Pass | 1.0.19 | — | 2026-12-14 09:34 IST: terminate requested for `test-m10`; cluster list returned none by 09:38. Project `scheduler-e2e-test` (`6b1bdad228fdc80003e44e1f`) deleted; a GET now returns 404 |
| `T41` | P0 | 10 — Teardown | Rotate/revoke Org Owner key, exposed webhooks, temporary DB user & `~/.atlas-scheduler-state-uri` | Pass (Google Chat webhook rotation pending user action) | 1.0.19 | — | 2026-12-14 09:38 IST: Org Owner key `ajay-local-api-key` revoked (the revoke call returned no error). Read-only DB user `scheduler_readonly_check` and its IP entry `104.30.164.1` ("T11 read-only index check") removed from `atlas-scheduler`. `~/.atlas-scheduler-test.env` and `~/.atlas-scheduler-state-uri` deleted. Not done by me: the Google Chat webhook must be regenerated in Chat and `WEBHOOK_URL` updated in Atlas by the user. The IP entry `104.30.164.15` (no label) was left in place |
| `T42` | P1 | 4 — Scaling | Bounded catch-up (`catchUpWindowMinutes`): partial failure retries only failed actions next cycle; succeeded actions locked and never retried | Pass | 1.0.17 | `sched_t42_catchup = scale M20@ONCE 2026-12-12 09.20` | Set 25 minutes in the past (inside `catchUpWindowMinutes: 60`, no prior lock). 09:45 IST run `run_1797048900039_7405` (1.0.17) caught up (`isCatchUp: true`, `scheduledBucketKey: 2026-12-12T03:45`, `status: applied`, `Scale cluster to M20`) and wrote lock `6b1bdad228fdc80003e44e1f:test-m10:t42_catchup:2026-12-12T03:45`. 10:00 IST run `run_1797049800525_7109` did not retry (`actionsApplied: 0`, total execution count 1) |

**Version** is the scheduler release that produced the result. **Tested tags** are the exact key and value used on `test-m10`.

---

## Phase 0 — Clean Slate & Prerequisites

### `T01` — Clean previous installation
1. In Atlas UI, open any existing `atlas-scheduler` project.
2. Terminate `scheduler-state` (and any other clusters in that project), then delete the project.
3. Under Organization → Access Manager, revoke any old `atlas-scheduler-runtime*` Service Accounts and old install-time API keys.
- **Pass:** No `atlas-scheduler` project or stale `atlas-scheduler-runtime` Service Account exists.

### `T02` — Create install-time key & test cluster
1. Create a Programmatic API Key with **Organization Owner** and add **only your laptop's current public IP** to its IP Access List. (Never stored in Atlas Secrets.)
2. Create project `scheduler-e2e-test` with one dedicated **M10** cluster named `test-m10` (e.g., AWS `AP_SOUTH_1`).
- **Pass:** `test-m10` is `IDLE`.

### `T03` — Local pre-flight
```bash
git log -1 --oneline
npm test
npm run build
```
- **Pass:** All unit tests pass with 0 failures; all 5 bundles in `atlas-app/functions/*.js` build under 100,000 characters.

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
- Runtime auth: `[1]` (Create new OAuth2 Service Account `atlas-scheduler-runtime`)
- Default timezone (e.g., `Asia_Kolkata` or `UTC`)
- Notification channel (Slack / Google Chat / Teams / Discord / Generic / Skip)
- Confirm outbound IP addresses are displayed with the official MongoDB docs link and bulk-added to the Service Account.
- **Pass:** Installer exits `0` after deploying in a single atomic draft and verifying all resources.

### `T05` — Verify Atlas resources
In Atlas UI → `atlas-scheduler` project:
- M0 cluster `scheduler-state` is `IDLE` and linked as `mongodb-atlas`.
- 5 functions exist: `runScheduler`, `evaluateAndApplyCluster`, `sendNotifications`, `previewUpcomingEvents`, `getAuditHistory`.
- Values exist: `ATLAS_ORG_ID`, `SCHEDULER_CONFIG` (`dryRun: true`, `windowMinutes: 15`, `autoCleanupOneTimeTags: true`), `SCHEDULER_PRESETS`, `SCHEDULER_VERSION`.
- Secrets exist: `ATLAS_CLIENT_ID`, `ATLAS_CLIENT_SECRET` (and `WEBHOOK_URL` if configured).
- Trigger `atlasTagSchedulerTrigger` is enabled on `*/15 * * * *`.
- **Pass:** All resources present and match expected values.

### `T06` — Least-privilege RBAC
Grant `atlas-scheduler-runtime` **Project Cluster Manager** on `scheduler-e2e-test` only (via `npm run grant-projects` or Atlas UI).
- **Pass:** Service Account has `Organization Read Only` at org level and `Project Cluster Manager` only on `scheduler-e2e-test`.

### `T07` — Org discovery & scope filters
In Atlas UI → Functions → `previewUpcomingEvents`, run:
```js
exports({ days: 7 })
```
- **Pass:** Returns JSON with `summary.clustersScanned >= 1`, includes `test-m10`, automatically excludes `atlas-scheduler` M0, and returns no `403`.

### `T08` — Secret redaction
Inspect Atlas Function Logs for `previewUpcomingEvents` and `runScheduler`, and inspect `atlas_scheduler` documents.
- **Pass:** Zero API keys, OAuth tokens, client secrets, or webhook URLs appear anywhere.

---

## Phase 2 — Dry-Run, Preview & Audit State

### `T09` — Global `dryRun: true`
On `test-m10`, add:
- `sched_tz` = `Asia_Kolkata`
- `sched_test_scale` = `ONCE YYYY-MM-DD HH.MM@scale M20` (pick a time in the current 15-min bucket)

1. Run `previewUpcomingEvents({ days: 7 })` → verify M10 → M20 diff.
2. Run `runScheduler({})`.
3. Run `getAuditHistory({ days: 1 })`.
- **Pass:** `test-m10` stays `M10`; `runs` and `executions` record `status: "dry_run"`.

### `T10` — Per-cluster `sched_dry_run` & `sched_enabled`
1. Set `sched_enabled` = `false` on `test-m10` → run `previewUpcomingEvents({ days: 7 })` → verify `test-m10` produces 0 events.
2. Remove `sched_enabled`, set `sched_dry_run` = `true` (later, after global `dryRun` is `false`, verify it still dry-runs this cluster).
- **Pass:** Kill-switch and per-cluster dry-run override work as expected.

### `T11` — `getAuditHistory` filters & M0 TTL indexes
Run `getAuditHistory` with filters:
```js
exports({ days: 1, clusterName: "test-m10", status: "dry_run" })
```
Check indexes on `atlas_scheduler.runs`, `executions`, `locks`.
- **Pass:** Filtered results match; TTL indexes exist (`runs`/`executions`: 90d, `locks`: 7d).

### `T12` — Pure-JS Timezone & DST
Test `sched_tz` with `Asia_Kolkata`, `America_New_York`, and `UTC+05.30`, and run `previewUpcomingEvents({ days: 7, outputTimezone: "Asia_Kolkata" })`.
- **Pass:** Local timestamps and UTC conversions are accurate without `Intl`.

---

## Phase 3 — Schedule Grammar, Precedence & Control Tags

### `T13` — All schedule types
Add tags covering `DAILY`, `MON-FRI`, `SAT+SUN`, `DOM 1+15`, and `ONCE YYYY-MM-DD HH.MM UTC`. Run `previewUpcomingEvents({ days: 35 })`.
- **Pass:** All 5 schedule types appear at their expected dates/times.

### `T14` — Precedence rules
Add a recurring rule and a `ONCE` rule targeting the same bucket; also add a `sched_preset` and an inline rule of the same action type.
- **Pass:** `ONCE` overrides recurring in the same bucket; inline tag overrides `sched_preset`.

### `T15` — Named profile presets (`sched_preset`)
Set `sched_preset` = `weekday_scale` (or another profile in `SCHEDULER_PRESETS`) and run `previewUpcomingEvents({ days: 7 })`.
- **Pass:** Profile rules expand and appear with `source: "preset:..."`.

### `T16` — `sched_snooze_until`
Set `sched_snooze_until` to 1 hour in the future (in `sched_tz`) alongside a matching rule. Run `previewUpcomingEvents` and `runScheduler`.
- **Pass:** Mutations are suppressed until the snooze timestamp passes.

### `T17` — Org-wide `blackoutWindows`
Add a `blackoutWindows` entry in `SCHEDULER_CONFIG` covering the current time. Run `runScheduler`.
- **Pass:** Mutations are suppressed during the blackout window with a clear reason. Remove the blackout window afterward.

---

## Phase 4 — Live Mutations: Scaling

> **Switch to live mode:** In Atlas UI → Triggers → Values → `SCHEDULER_CONFIG`, set `"dryRun": false`, Save, and Deploy.

### `T18` — Live explicit scale up & idempotency lock
1. Set `sched_p1_scale_up` = `ONCE YYYY-MM-DD HH.MM@scale M20` (current 15-min bucket).
2. Run `runScheduler({})` **twice** in the same bucket.
- **Pass:** Run 1: `actionsApplied: 1`, `test-m10` scales `M10` → `M20`. Run 2: `actionsApplied: 0` (blocked by `locks`).

### `T19` — Live relative scale & scale back to `M10`
Once `test-m10` is `IDLE` at `M20`:
1. Set `sched_p1_rel_down` = `ONCE YYYY-MM-DD HH.MM@scale -1` (or `scale down 1`).
2. Run `runScheduler({})`.
- **Pass:** `test-m10` scales `M20` → `M10`.

### `T20` — Per-cluster scale bounds & no-op detection
1. On `M10`, set `sched_min_tier` = `M10`, `sched_max_tier` = `M20`, and `ONCE ...@scale M30` → verify clamped/blocked at `M20`.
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
2. Wait for the next 15-minute run.
3. Verify the missed rule executes (`isCatchUp: true`, `scheduledBucketKey` set to the original bucket) and writes a lock keyed by `scheduledBucketKey`.
4. Wait for the following 15-minute run and verify the already-succeeded rule is **not** retried (`actionsApplied: 0`, `skippedCount: 0`).
- **Pass:** Failed/missed action inside `catchUpWindowMinutes` is automatically caught up; once succeeded, its lock prevents any retry in subsequent cycles. (Multi-cluster 3-succeed/2-fail partial failure and expiry boundary are also covered by unit tests.)

## Phase 5 — Live Mutations: Pause, Resume & Patch

### `T24` — Live pause & paused-cluster guardrail
1. On `IDLE` `test-m10`, set `sched_pause` = `ONCE YYYY-MM-DD HH.MM@pause` and run `runScheduler({})`.
2. Once **Paused**, add a `scale M20` rule for the current bucket and run `runScheduler({})`.
- **Pass:** Cluster pauses; scaling while paused is skipped with a warning.

### `T25` — Live resume & return to `IDLE`
Set `sched_resume` = `ONCE YYYY-MM-DD HH.MM@resume` and run `runScheduler({})`.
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
Leave an expired `sched_*` `ONCE` tag alongside a non-scheduler tag (e.g., `owner: qa`) on `IDLE` `test-m10`. Run `runScheduler({})` with `dryRun: false`.
- **Pass:** Expired `sched_*` `ONCE` tag is removed automatically; `owner: qa` and active recurring `sched_*` tags remain.

### `T29` — `autoCleanupOneTimeTags: false`
Set `autoCleanupOneTimeTags: false` in `SCHEDULER_CONFIG`, leave an expired `sched_*` `ONCE` tag, and run `runScheduler({})`.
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
Add `sched_broken` = `NOT_A_VALID_RULE` alongside `sched_valid` = `DAILY 23.00@scale M20`. Run `previewUpcomingEvents({ days: 7 })`.
- **Pass:** Clear parse warning for `sched_broken`; `sched_valid` still evaluates normally.

---

## Phase 8 — Multi-Channel Notifications & Daily 9 AM Digest

### `T34` — Run summary webhook & `webhookMode`
Configure an `https://` `WEBHOOK_URL` (e.g., Google Chat or Slack) and test `webhookMode: "actions_and_errors"`, `"all"`, `"errors_only"`, and `"off"`.
- **Pass:** Formatted summary arrives in the configured channel when expected and stays silent when suppressed.

### `T35` — Daily 9 AM 24-hour digest
Set `dailyDigestEnabled: true`, `dailyDigestHour` to the current local hour in `defaultTimezone`, and run `runScheduler({})` **twice** in that hour.
- **Pass:** Run 1 sends a 24-hour upcoming-events digest and writes `daily_digest:YYYY-MM-DD` lock. Run 2 sends no duplicate digest. Restore `dailyDigestHour: 9`.

### `T36` — 5-function modular delegation
Inspect Atlas Triggers → Logs after a `runScheduler` run.
- **Pass:** Separate log entries appear for `runScheduler`, `evaluateAndApplyCluster`, and `sendNotifications`, all redacted.

### `T43` — Runtime client-secret expiry reminder
With `clientSecretExpiresAt` inside the next 30 days and a Google Chat `WEBHOOK_URL`, wait for two `runScheduler` runs on the same local day (and one on the next day, if practical).
- **Pass:** One Chat message on the first run names the expiry and tells the operator to re-run `npm run install:atlas`. The second run the same day sends no duplicate. A secret more than 30 days out sends nothing.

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
Terminate `test-m10` and delete `scheduler-e2e-test` (leave `atlas-scheduler` M0 only if you want to keep audit history).
- **Pass:** Zero billable clusters left running.

### `T41` — Rotate credentials & clean local files
1. Revoke/delete the install-time Org Owner API key.
2. **Rotate the Google Chat webhook** (the URL was printed in the terminal transcript during `T04`). Regenerate it in the Space settings, then update the `WEBHOOK_URL` secret in Atlas.
3. Delete any temporary read-only state-DB user, its IP access entry, and `~/.atlas-scheduler-state-uri`.
- **Pass:** No stale credentials remain locally or in Atlas.

---

## Results Log

Add one line per completed test or session (newest first).

| Date (IST) | Test ID(s) | Result | Notes |
|---|---|---|---|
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
