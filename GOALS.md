# /goal commands — run one stage at a time

Setup (once):
1. Put this folder (with `docs/SPEC.md`, `CLAUDE.md`, `GOALS.md`) in a new git repo and `cd` into it.
2. Start Claude Code (v2.1.139+), switch to **auto mode** so turns run unattended.
3. Paste ONE goal below. When it reports achieved, review and commit, then paste the next.

Each goal is under the 4,000-character limit. The evaluator only reads the conversation, so every goal asks Claude to print the proof (test output, command exit codes) in the transcript.

---

## Stage 1 — Rules engine

```text
/goal Build stage 1 (rules engine) exactly as specified in docs/SPEC.md §2, §4 and §6. Read docs/SPEC.md and CLAUDE.md first.

Done when ALL of the following are shown in this conversation:
1. A pnpm-workspace TypeScript (strict) monorepo exists with packages/shared and packages/rules-engine. packages/rules-engine has ZERO runtime dependencies (print its package.json "dependencies" field: empty or absent).
2. Schemes Standard Hours solo, Standard Hours two-up, BFM solo and BFM two-up are defined as data (not hard-coded logic). A custom scheme can be loaded from JSON and is validated.
3. evaluate() and forecast() are implemented as pure functions (no clock reads, no I/O), covering both written (15-min rounding) and electronic (per-minute) recording modes, base-time-zone counting, overlapping 24h periods, night rest breaks, long/night work time with the BFM 36h cap, scheme switching with the 48h reset, and the WA/NT unsupported-jurisdiction guard.
4. Every one of the 14 test cases in SPEC.md §4.6 exists as a separately named Vitest test, plus fast-check property tests. `pnpm test` exits 0 and the output is printed showing the test names passing.
5. Coverage for packages/rules-engine is >= 90% lines and branches (print the coverage summary).
6. `pnpm typecheck` and `pnpm lint` both exit 0 (print the output).
7. docs/RULES_SOURCES.md lists every numeric limit in SPEC.md §4.4 and every counting rule in §4.5 with an official source URL (nhvr.gov.au or the in-force Heavy Vehicle (Fatigue Management) National Regulation) and the date checked, and resolves or lists under UNVERIFIED each open item in §4.7. If an official value differs from SPEC.md, the code follows the official value and the difference is recorded in docs/DECISIONS.md. Values are never invented.
8. A final summary is printed listing anything UNVERIFIED and any spec deviations.

Constraints: do not modify the §4.6 expected outcomes to make tests pass unless an official source proves them wrong (record that in DECISIONS.md). No mobile app code in this stage. Stop and report after 80 turns if not done.
```

---

## Stage 2 — Driver app

```text
/goal Build stage 2 (driver app) as specified in docs/SPEC.md §5 and §6, using packages/rules-engine from stage 1 without changing its public API (if a change is truly needed, record it in docs/DECISIONS.md and keep all stage 1 tests passing). Read docs/SPEC.md, CLAUDE.md and docs/DECISIONS.md first.

Done when ALL of the following are shown in this conversation:
1. apps/mobile is an Expo + TypeScript app using expo-router, with onboarding (scheme, two-up, base + base time zone, rego, WWD number), a home screen with a live countdown driven by forecast(), today's 15-minute timeline, and work/rest logging.
2. Storage is local-first SQLite and implements the §6 append-only, hash-chained event store: corrections are new events with a reason, and nothing is updated or deleted. Unit tests prove a tampered record is detected.
3. Motion detection only SUGGESTS state changes, and nothing is committed without driver confirmation (tested).
4. isInteractionAllowed(speedKmh) blocks interactive UI above 10 km/h. Warnings fire at 60/30/15/5 minutes before the earliest limit via expo-speech plus a glanceable banner (tested with a mocked clock and location).
5. The legal-record disclaimer appears in onboarding and settings.
6. `pnpm test`, `pnpm typecheck` and `pnpm lint` all exit 0 across the whole repo (print output). Includes jest/react-native-testing-library tests for onboarding, logging and the warning flow.
7. `npx expo export --platform android` and `npx expo export --platform ios` both succeed in apps/mobile (print the tail of each output).
8. docs/MANUAL_TEST.md lists the on-device checks a human must do (background location on real iOS/Android, audio while screen locked).

Stop and report after 100 turns if not done.
```

---

## Stage 3 — Photo checker

```text
/goal Build stage 3 (photo checker) as specified in docs/SPEC.md §7, in packages/diary-reader, and wire it into apps/mobile (camera capture screen → results screen). Read docs/SPEC.md, CLAUDE.md and docs/DECISIONS.md first.

Done when ALL of the following are shown in this conversation:
1. Template geometry for the pre-Aug-2026 daily sheet and WWD v1.4 is stored as data. The source for each (official NHVR PDF, or best-effort with reasons) is recorded in docs/DECISIONS.md.
2. A synthetic fixture generator renders at least 200 sheets (both versions) from random valid and invalid schedules, with the §7 distortions applied, and writes ground-truth JSON.
3. The reader recovers the per-15-minute work/rest grid with >= 98% cell accuracy and >= 90% fully-correct sheets on the synthetic set (print the accuracy report).
4. The comparer reports per-15-min differences against an app log, missing mandatory fields (and does NOT flag fields made optional from 1 Aug 2026), and rule breaches visible on the sheet via packages/rules-engine. Each is covered by tests.
5. Handwritten field reading sits behind a FieldReader interface with a mock implementation used in tests. The vision-model implementation calls a server endpoint (stub server in /apps/api, no API keys in the mobile app).
6. If packages/diary-reader/fixtures/real/ contains photos with ground truth, the accuracy report includes them separately.
7. `pnpm test`, `pnpm typecheck`, `pnpm lint` exit 0 repo-wide, and both expo exports still succeed (print output).

Stop and report after 100 turns if not done.
```

---

## Stage 4 — Subscriptions, sync and PDF export

The owner has paid for Apple Developer and Google Play Console accounts, activated RevenueCat, and selected Supabase as the backend.

```text
/goal Build Stage 4 for LogM8 using RevenueCat for subscriptions and Supabase for cloud backup and sync. Add PDF export. Read docs/SPEC.md §3, §5 and §6, CLAUDE.md, and docs/DECISIONS.md first.

Show evidence for each completion criterion in the conversation.
1. Apple App Store and Google Play products unlock the same LogM8 subscription for the same signed-in account. Show sandbox purchase and restore on both platforms. Test entitlement changes for renewals, expiry and refunds, plus duplicate and out-of-order billing events. Confirm billing state used by Supabase comes from RevenueCat through a server-verified path.
2. Drivers can opt in to authenticated Supabase backup, then restore their history on a replacement device. Tests prove that users can access only their own data. Recorded events retain their original order and hashes. Verify integrity before accepting a restore. Verify the local log against the last backed-up head to detect missing records. Show that interrupted uploads and retries preserve both copies, and that conflicting histories are surfaced without overwriting either copy.
3. Verify that local work/rest logging, fatigue alerts and access to existing local records work through loss of connectivity and unavailable or expired subscription status. Keep the driving interaction lock in effect. Keep diary photos on-device.
4. Drivers can select a date range and share a PDF of records and their rules evaluation. The PDF includes the ruleset version, integrity status and the Written Work Diary disclaimer. Verify the output offline on iOS and Android and keep JSON export available.
5. Print results for pnpm test, pnpm typecheck, pnpm lint and Expo exports for both platforms. Record sandbox and device checks in docs/MANUAL_TEST.md. Confirm the final app identifiers and the owner's intended store and Supabase projects before connecting production services. List any checks blocked by missing access or store setup.
```

---

## Stage 5 — EWD application

- **Stage 5 (EWD application):** download the current NHVR EWD Standards and application form, then run a goal like: `/goal docs/EWD_GAP_ANALYSIS.md maps every requirement in <EWD Standards file> to the code/feature that meets it or marks it as a gap with an estimate`.

---

## Branch — Insurer-recommended programme (telematics + fatigue evidence)

Idea (2026-12-07): insurers recommend LogM8 to the transport operators they insure. Operators that use it can earn
lower premiums; insurers get evidence of lower risk (fewer fatigue breaches, safer driving), so both sides benefit.
Evidence = fatigue compliance from the rules engine + telematics (phone sensors first; fleet telematics devices later
through an adapter). This goes beyond SPEC §8 ("operator dashboards" out of scope), so it runs on its own branch:

1. Commit or stash work on `main`, then `git switch main && git pull && git switch -c feat/insurer-programme`.
2. Start Claude Code in auto mode and paste the goal below.
3. Have a lawyer and the partner insurer review `docs/INSURER_SOURCES.md` before any real data is shared.

Follow-on stage (not in this goal): rest and route planning ("best routes") on a planned trip, using forecast() and a
public heavy-vehicle rest-area dataset, with no turn-by-turn navigation.

```text
/goal On branch feat/insurer-programme, turn LogM8 into an app insurers recommend to the transport operators they insure: operators that use it can earn lower premiums, and insurers get evidence of lower risk. Evidence combines fatigue compliance from packages/rules-engine with telematics (driving behaviour). Read docs/SPEC.md, CLAUDE.md, docs/DECISIONS.md and docs/RULES_SOURCES.md first. LogM8 stays a compliance assistant: the Written Work Diary is the legal record, and nothing may claim the app "ensures" safety, rest or compliance.

Done when ALL of the following are shown in this conversation:
1. docs/SPEC_INSURER.md defines roles (driver, operator, insurer partner, LogM8 admin); how an insurer recommends LogM8 and links an operator's policy (enrolment code); what each role sees; the evidence report; each telematics signal and its definition; and what is out of scope (premium pricing, insurance advice, claims). It lists decisions owed by the owner or the insurer.
2. docs/INSURER_SOURCES.md records, with official URLs and dates checked: Privacy Act 1988 / Australian Privacy Principles; workplace surveillance and tracking-device laws in QLD, NSW, VIC, SA, TAS and ACT; HVNL Chain of Responsibility (s26C); whether the referral or data arrangement needs an AFS licence (Corporations Act Ch 7); and rules on insurers' use of telematics data (e.g. the General Insurance Code of Practice). Unverified items are listed UNVERIFIED. Nothing is invented.
3. packages/telematics: pure, tested functions turn location and motion samples into per-trip signals (harsh braking, acceleration and cornering; speeding against a licensed speed-limit source if one is found, else a configured threshold; night driving; continuous driving; distance). Thresholds are versioned data. Collection is passive and background-only; the driving lock is unchanged, and battery and background checks are in docs/MANUAL_TEST.md. An adapter interface for fleet telematics devices exists with a mock; no vendor is connected.
4. Consent: a driver opts in per operator and per insurer before any data leaves the phone; withdrawal stops future sharing. Grants and withdrawals are append-only events in the hash chain. Tests prove nothing is shared without consent or after withdrawal.
5. Driver first: drivers see their own fatigue and driving results, and exactly what will be shared, before it is shared. Results are never used for automatic discipline.
6. Insurer report: fleet-level aggregates only (shifts without a fatigue breach, breaches by severity, rest taken vs required, telematics events per 100 km, share of night and continuous driving) from a pure, versioned, tested function. No driver identities or raw GPS traces. Each report states the ruleset and telematics versions, period, driver and trip counts, hash-chain integrity, and a signature the insurer can verify (tested, including a tampered report).
7. apps/fleet on Supabase: operators see consenting drivers' compliance and trends; insurers see only reports shared with them (row-level-security tests).
8. Drivers who are not enrolled see no change: every existing test passes unmodified. `pnpm test`, `pnpm typecheck`, `pnpm lint` exit 0 and both Expo exports succeed (print output). A final summary lists UNVERIFIED items and open legal and commercial questions.

Constraints: packages/rules-engine stays pure, expected outcomes unchanged. No premium pricing, insurance advice or automatic driver discipline. No interactive UI while driving. Record judgement calls in docs/DECISIONS.md. Connect no real insurer, telematics vendor, production data or paid service until the owner confirms. Stop and report after 150 turns if not done.
```
