# Decisions and deviations

Format: date — decision — reason. Sources are as keyed in `docs/RULES_SOURCES.md`.

## Stage 1 (rules engine), 2026-11-15

### Official values vs SPEC
- **2026-11-15 — No numeric limit in SPEC §4.4 differs from the official tables.** Every value was checked
  against REG / REG-OLD and NHVR-WRH (see RULES_SOURCES.md). No §4.6 expected outcome was changed.
- **2026-11-15 — Standard Hours ≥ 24 h periods count from the end of the *longest* major rest required in that
  period (HVNL s247(a) as amended).** This is the official form of SPEC §4.5. It gives the same result for all
  Standard Hours rows. BFM keeps the pre-reform wording ("a relevant major rest break"), so for BFM every listed
  major rest is a counting start: BFM two-up 7 days = ≥ 24 h or ≥ 7 h stationary; BFM solo 14 days = ≥ 24 h or a
  night rest break (as in the NHVR-CT example).
- **2026-11-15 — Apparent misprint in REG Sch 1 Table 3 (two-up, 11 h):** column 4 reads "< 10¾ hours work time:
  minor" and "≤ 10¾ hours work time: substantial", which overlap. Implemented the same as Table 1 (solo):
  ≤ 10¾ h minor, > 10¾ h substantial. Reason: the reading consistent with every other row; only the severity
  label is affected, never whether there is a breach.

### Scheme data model (SPEC §4.3)
- **2026-11-15 — `minRest` is an array of requirements, not a single object.** Several rows have more than one
  rest requirement (e.g. BFM solo 14 days has four), and s22(3) says some of them cannot be met by the same rest.
  Added fields: `allowSleeperMoving`, `afterMaxWork`, `exclusiveGroup` (s22(3) non-concurrency),
  `splitRestDefence`, `tiers` (risk categories) and `id`/`description`. Also added at scheme level: `longNight`,
  `switchingOut` and `resetRestMinutes`. `majorRest` is a list of alternatives. The SPEC field names (`total`,
  `minBlock`, `continuous`, `stationary`, `nightRest`, `count`, `consecutive`, `countFrom`, `majorRest`) are kept.
- **2026-11-15 — Built-in schemes are JSON files** (`packages/rules-engine/src/schemes/*.json`), loaded through the
  same validator as custom schemes. A JSON Schema (`schemeJsonSchema`) is exported for tooling. The engine's own
  validator (zero dependencies) also enforces cross-field rules, e.g. a period under 24 h may not use
  `relevant_major_rest`, `minBlock` ≥ 15, and a night rest break is 7 h continuous stationary.
- **2026-11-15 — Standard Hours bus tables (REG Sch 1 Table 2) are not included.** SPEC stage 1 covers trucks. They
  can be added as data later.
- **2026-11-15 — The custom-scheme validator requires `switchingOut`.** AFM, ACH and exemption schemes should set
  `reset_only` (HVNL s263(1)(b)). The engine does not infer it from `family`, so the data stays explicit.

### Counting
- **2026-11-15 — Counting starts (U5).** A rest end is a counting start for a period ≥ 24 h when (a) the rest
  qualifies as the relevant major rest, or (b) no qualifying major rest ended within the preceding period length
  ("if you have not taken the required rest break, count from the end of any rest break", NHVR-CT). Reason:
  this is the most direct reading. For compliant drivers it never adds periods, because the next qualifying rest
  always ends within one period.
- **2026-11-15 — A record that starts with work is treated as if a rest ended at its first minute** (notice
  `record_start_assumed_after_rest`). Reason: earlier history is unknown, and checking from the first minute is
  the conservative choice.
- **2026-11-15 — Minimum-rest requirements are only checked for periods that are complete** (period end ≤ end of
  record). Maximum-work limits are checked for partial periods too. Reason: a driver cannot yet have failed to
  take a rest whose deadline has not passed. `forecast()` covers upcoming deadlines.
- **2026-11-15 — Rests are clipped to the period.** Only the part of a rest inside a period counts towards it. A
  night rest break counts in a period only if its 7 h night portion (or its 24 h) lies inside the period.
- **2026-11-15 — A rest with no `restLocation` is treated as rest that is NOT stationary** (notice
  `rest_location_unknown`). Reason: safety-critical. This can only produce more warnings, never hide one.
- **2026-11-15 — Written mode uses a clock-aligned 15-minute grid (U1, SPEC case 2).** A block containing any
  work is all work. A block is rest only if it is rest for the full 15 minutes. A block that mixes rest kinds
  counts as non-stationary rest. All Australian base offsets are multiples of 15 minutes, so the grid is aligned
  in UTC. Reason: this matches the WWD daily-sheet grid and SPEC, and for work it is never less than duration rounding.
- **2026-11-15 — Electronic mode floors instants to the whole minute** (periods under 1 minute are not counted,
  s19A(3)). Rest under 15 minutes is still rest time: it ends work and starts a < 24 h period, but it does not
  count towards any minimum rest (s19A(4)).
- **2026-11-15 — The EWD 8-minute minor-breach tolerance (REG s5(5)) is NOT applied.** Reason: it applies only to
  a driver using an approved electronic work diary. This app is not one (SPEC §1), so electronic mode is
  per-minute counting only.
- **2026-11-15 — Long/night work time (U3).** Within each 24 h period (counted under the scheme's 24 h rule), the
  work after the first 12 h of work is "long". Work between 00:00 and 06:00 base time is "night". The union is
  counted once. Each continuous run of long/night minutes is rounded up to 15 minutes, in both recording modes
  (the REG-OLD s3 examples are part of the definition, not diary-specific). Reason: literal reading, and never
  less than the alternative.
- **2026-11-15 — Night rest breaks (U4).** One continuous stationary rest yields one night rest break for each
  local night (22:00–08:00) in which it has ≥ 7 continuous hours. A ≥ 24 h rest with no such night still counts
  once. A night rest break's "day" is the local date of the evening it starts. "Consecutive days" means
  consecutive such dates.
- **2026-11-15 — BFM split rest (U2) is reported as a defence notice, not as compliance.** If a 24 h period lacks
  7 h continuous stationary rest but has 6 h + 2 h, and the previous 24 h did not rely on a split rest, the engine
  emits `bfm_split_rest_defence` instead of a breach. Reason: HVNL-OLD s255 makes it a defence the driver must
  prove, and it cannot be planned. The 6 h part of a split is also used as a counting start, as SPEC §4.5
  says; this is unverified.
- **2026-11-15 — Each breach is one rule/requirement in one counting period.** Overlapping breached periods are
  not merged. Reason: merging would hide overlapping periods (SPEC §4.5), and it would break the property that
  adding work never reduces the breach count. The app layer can group breaches for display.

### Scheme switching
- **2026-11-15 — Switching is modelled as `ctx.schemeChanges: {at, scheme}[]`.** At each change: if the change
  falls inside (or at the end of) a rest of ≥ `resetRestMinutes` of the scheme being left, it is a reset, and the
  new scheme counts from the end of that rest (HVNL s263(2)). Otherwise, if the old scheme's `switchingOut` is
  `reset_only` (ACH / AFM / exemption), it is a `scheme_switch` breach. Otherwise the new scheme's rules are
  evaluated over the history before the change (2 × its longest period), and any breach makes it a `scheme_switch`
  breach. After the change, the new scheme's periods include the work done before the change.

### Jurisdiction
- **2026-11-15 — Unsupported jurisdictions.** The result is `unsupported_jurisdiction` (never a pass) when the base
  time zone is WA/NT (Perth, Eucla, Darwin and aliases) or is not an Australian HVNL base zone, or when any event
  is tagged `jurisdiction: 'WA' | 'NT'`.
- **2026-11-15 — Added optional `jurisdiction` and `activity` fields to `WorkRestEvent`.** Both are additive.
  `jurisdiction` lets the engine detect WA/NT journeys (SPEC §1). `activity` (driving / other work) is
  descriptive only: all work counts (HVNL s221 "work"; SPEC case 3).

### Forecast
- **2026-11-15 — `forecast()` works by evaluating hypothetical futures with the same engine:** keep working
  for t minutes, then rest. `minutesUntilBreach` for each limit is the largest t with no new breach of that limit
  (binary search). The record is assumed to continue in its last state until `now`; events after `now` are
  ignored.
- **2026-11-15 — `minimumRestToClear` is the shortest rest, taken when the earliest limit is reached, after which
  work can resume without a new breach** (searched in 15-min steps up to 48 h, then refined to the minute in
  electronic mode). `earliestRestart` = now + minutesToEarliest + minimumRestToClear. SPEC case 4 gives a 06:00
  restart.
- **2026-11-15 — Requirements that need several distinct rests or night rest breaks** (exclusive groups,
  `count` > 1, night rest, after-max-work) cannot be judged from the single-rest "stop now" plan. Their open
  periods are left out of the comparison and are never reported as "already binding". Reason: avoid false
  "0 minutes" warnings; they are still fully checked by `evaluate()`.

### Repository / tooling
- **2026-11-15 — Installed pnpm 10 globally with `npm i -g pnpm@10`.** Node 26 no longer ships corepack.
- **2026-11-15 — TypeScript pinned to ~6.0.** typescript-eslint 8.72 supports TypeScript < 6.1. TypeScript 7 exists
  but is not yet supported by the linter.
- **2026-11-15 — `@logm8/shared` is types-only.** rules-engine imports it only with `import type`, and lists it
  under `peerDependencies` / `devDependencies`. So rules-engine has no `dependencies` field (zero runtime
  dependencies). A test enforces this, and ESLint bans clock reads, `Math.random` and I/O imports in
  `packages/rules-engine/src`.
- **2026-11-15 — Time zones use the ECMAScript built-in `Intl` API** (not a dependency). Stage 2 must confirm that
  the React Native (Hermes) build has full time-zone support.
- **2026-11-15 — The "adding work never reduces the breach count" property test interprets "adding work" as
  appending work time at the end of the record.** Converting an earlier rest into work can legitimately remove
  a counting start (a rest end), so breach counts are not monotonic under that operation.
- **2026-11-15 — SPEC case 3 ("12 h work in an 11 h period") cannot happen literally.** The test uses a 12 h shift
  (9 h driving + 3 h loading/inspection). The 11 h period from 06:00 contains 10 h 30 min of work (8 h 30 min of it
  driving), so counting all work gives the breach and counting driving alone would not. The expected outcome
  (breach) is unchanged.

## Stage 2 (driver app), 2026-11-15

### Rules-engine change found while building stage 2 (no public API change)
- **2026-11-15 — Fixed a stage 1 false positive: one long rest can serve two rest requirements.** A fresh-start
  `forecast()` for a two-up scheme reported a limit of "0 minutes" because a single continuous rest could not
  satisfy both "24 continuous h" and "24 h in blocks of ≥ 7 h". Fatigue Reg s22(3) says the two requirements
  cannot be fulfilled *concurrently*, i.e. the same minutes cannot count twice (Schedule 3 example: a 48 h rest is
  one 24 h rest plus a further 24 h). `requirements.ts` now allocates minutes of a rest to a requirement and leaves the
  rest available (previously the whole run was consumed). This affects Standard two-up 7 days, BFM two-up 7 days and
  BFM solo 14 days. Regression tests were added (48 h and 60 h rests satisfy both; 40 h does not). All stage 1 tests
  pass unchanged. Public API (`evaluate`, `forecast`, scheme JSON) is unchanged.

### Architecture
- **2026-11-15 — Controller pattern.** All behaviour (logging, motion suggestions, warnings, gating) lives in a
  plain TypeScript `DriverController` with injected ports (`EventStore`, clock, speech, location). React only
  subscribes via `useSyncExternalStore`. Reason: warning and suggestion flows can be tested with a mocked clock,
  location and speech, with no native modules.
- **2026-11-15 — Event store.** One append-only `events` table; types `profile`, `state_change`, `correction`.
  Profile and scheme changes are events too (nothing mutable). SQLite triggers reject UPDATE and DELETE
  (defence in depth; the store API also has neither). Hash = SHA-256 over canonical JSON of
  `[seq, prevHash, type, payload, deviceTime, networkTime, position, appVersion]`. `verify()` checks seq continuity,
  the previous-hash link and the recomputed hash. SHA-256 comes from `expo-crypto`; tests use `node:crypto`.
  Tests run against real SQLite via `node:sqlite`.
- **2026-11-15 — Known limitation: truncating the newest records leaves a valid shorter chain.** Detecting it needs
  the head hash anchored off-device (stage 4 sync). Documented in `eventStore.ts` and MANUAL_TEST.md.
- **2026-11-15 — "Trusted time".** There is no network time source while offline-first, so `networkTime` is null in
  stage 2. The GNSS fix timestamp stored in `position.fixTime` serves as the trusted time. The position stamped on an
  event is the last fix seen (its `fixTime` shows how old it is).
- **2026-11-15 — "Evaluation history" (SPEC §6) is produced on export, not stored per change.** The JSON export
  contains the raw log, the integrity result, and an evaluation including `rulesetVersion`. Appending an
  evaluation event after every change was rejected: it doubles the log and adds nothing the log cannot reproduce.
- **2026-11-15 — Corrections.** A correction event carries the full replacement (or `void`); the latest correction
  for an entry wins. Corrections require a reason and an existing `state_change` target (enforced by the store).

### Safety
- **2026-11-15 — `isInteractionAllowed(speed)`:** blocks strictly above 10 km/h. Unknown speed is allowed so the app
  degrades to manual use without GPS (denied permission, tunnel, or a Wi-Fi-only iPad). A speed reading older than
  2 minutes is treated as unknown, so a lost GPS signal cannot lock the app forever. Trade-off: a tunnel longer than
  2 minutes unlocks the UI. To be reviewed with real drivers (MANUAL_TEST.md §4).
- **2026-11-15 — The lock is applied at the root layout** (every screen, including onboarding and settings), and the
  controller's write methods also refuse when moving (defence in depth).
- **2026-11-15 — Motion detection thresholds:** moving > 10 km/h for 30 s suggests "start work"; stopped < 3 km/h for
  15 min while working suggests "start rest" (15 min is the shortest rest that counts). Suggestions are back-dated to
  when the condition began, never auto-committed, and a dismissed suggestion is not repeated.
- **2026-11-15 — Warnings:** thresholds 60/30/15/5 minutes plus an extra "limit reached" at 0. Each fires once per
  work run and limit. If several thresholds were crossed while the app was suspended, only the most urgent is spoken.
  The countdown is the forecast minus elapsed time; the forecast assumes continuous work, so the two fall one-for-one.

### Forecast performance
- **2026-11-15 — Two-tier forecast (app side, no engine change).** A forecast over 17 days of history took about
  0.5 s on V8 and would be several times slower on Hermes. The app runs a **fast tier** (rules ≤ 82 h, 6 days of history)
  first and paints it, then a **slow tier** (7 and 14 day rules, plus the 24 h rule BFM long/night needs, 17 days) and merges
  the earliest limit. The tiers are scheme *data* variants. Must be timed on devices (MANUAL_TEST.md §8).
- **2026-11-15 — History for engine calls is trimmed to 17 days**, starting at a rest, so a record never begins part-way through work.

### Product
- **2026-11-15 — Hours option and base are changed through new `profile` events**, so a scheme change becomes an
  engine `schemeChanges` entry and the HVNL s263 rules (48 h reset or full compliance) are applied.
- **2026-11-15 — Base options are QLD, NSW, VIC, SA, TAS, ACT** (WA/NT not offered). ACT uses `Australia/Sydney` (same
  rules and avoids relying on the `Australia/Canberra` alias in Hermes).
- **2026-11-15 — Bundle identifiers `au.example.logm8` are placeholders** for the owner to replace before store submission.
- **2026-11-15 — iPad / tablet support.** `supportsTablet: true` and `orientation: default` (all orientations; cab
  mounts are often landscape). Layout is responsive: content is centred and capped (640 pt, 1180 pt wide);
  from 840 pt wide Home is two columns (status/countdown/controls | timeline/breaches), the timeline is one row of
  24 hours and the countdown is larger. Wi-Fi-only iPads have no GPS: they work in manual mode with spoken warnings
  but get no motion suggestions and no driving lock; this must be explained to drivers (cellular iPads have GPS).
- **2026-11-15 — Tooling:** pnpm `node-linker=hoisted` (`.npmrc`) for Expo/Metro; Metro resolves the rules-engine's
  `.js`-suffixed TypeScript imports (custom `resolveRequest`); Jest maps them the same way. Expo SDK 58 / React 19.3 / RN 0.88.
  RNTL 14 (async `render`/`fireEvent`).

## Stage 3 (photo checker), 2026-11-15

### Template geometry (both sheet versions)
- **2026-11-15 — The daily sheet layouts are data** (`packages/diary-reader/src/templates/v1.4.json` and
  `pre-2026.json`). Normalised geometry for the work/rest grid, the place/odometer/two-up rows, the field boxes and
  the checkboxes.
  - **Source:** the two daily-sheet images on page 4 of the NHVR information sheet *HVNL changes to recording
    information in the Written Work Diary* (10 June 2026). That sheet shows the pre-1-Aug-2026 sheet (1016×717 px)
    and v1.4 (981×703 px).
  - **Measurement:** grid lines were found by pixel analysis. On v1.4, midnight to midnight is x = 106–868
    (31.75 px/hour) and the work/rest rows are y = 468 / 512 / 556. On pre-2026, x = 111–897 (32.75 px/hour) and
    y = 478 / 524 / 569. Field and checkbox boxes were read off the images.
  - **Status:** best-effort. These are low-resolution images, not the printed PDF (which was not available), so the
    templates are flagged `calibration: best-effort` and must be calibrated against real photos (MANUAL_TEST.md §10).
    The reader re-locates the grid lines and hour ticks on every photo, which absorbs small template errors in the
    grid; field and checkbox boxes have no such correction.
- **2026-11-15 — The sheet version is detected automatically** by correlating the rectified photo with each
  template's printed layout. It can also be forced.
- **2026-11-15 — The printed layer used by the generator and for version detection is an approximation**
  (lines, boxes, shading and ticks from the template, with "pseudo-text" blocks instead of real lettering).
  Real-photo calibration may need real reference scans.

### Reading pipeline (pure TypeScript, runs on the phone)
- **2026-11-15 — No native or computer-vision dependency.** The steps are:
  1. JPEG decode (`jpeg-js`, pure JS).
  2. Page detection: Otsu threshold on a downscaled image, the largest bright component, then a sub-pixel fit of
     each paper edge.
  3. Homography rectification to a 1400 px wide canonical sheet.
  4. Grid refinement: grid lines re-located locally, and the 25 printed hour ticks located to absorb residual
     perspective error.
  5. Per-cell classification of the drawn line in the work or rest row (local-background ink coverage).
  6. Checkbox and field "ink present" detection that ignores pixels printed on the reference layout.

  Reason: works offline and keeps the photo on the device.
- **2026-11-15 — Assumes a light sheet on a darker background** (the capture screen tells the driver this).
  A sheet on a white table may not be found; the error message says so.
- **2026-11-15 — Handwriting is read through `FieldReader`.** The mobile app uses `HttpFieldReader`, which posts small
  greyscale PNG crops (not the whole photo) to the server, configured by `EXPO_PUBLIC_FIELD_READER_URL`. Without it,
  `NullFieldReader` is used and only the presence of handwriting is checked. No API keys are in the app (a test
  enforces this).
- **2026-11-15 — `apps/api` is a zero-dependency Node HTTP server** with a `VisionProvider` interface and a stub
  provider (every field returns "not read"). Choosing and configuring a real vision model (server-side credentials,
  privacy terms for diary content) is an owner decision for a later stage.
- **2026-11-15 — `noUncheckedIndexedAccess` stays on for the diary-reader.** Pixel loops use non-null assertions
  (no runtime cost; a helper call per pixel would be slow on Hermes). ESLint allows `!` only in
  `packages/diary-reader/src`.

### Accuracy measurement
- **2026-11-15 — The accuracy targets (≥ 98% cells, ≥ 90% fully-correct sheets) are measured on SYNTHETIC sheets
  only.** These are rendered from the same templates the reader uses, so they show that the pipeline handles
  rotation (±8°), perspective, blur, lighting gradients and JPEG noise. They do **not** show real-world accuracy:
  printed lettering, pen pressure, folded or creased pages, other surfaces and real lighting are not modelled.
  `pnpm --filter @logm8/diary-reader accuracy` reports `fixtures/real/` photos separately once they exist.
- **2026-11-15 — The synthetic images are generated, not committed** (`fixtures/synthetic/` is git-ignored;
  `pnpm --filter @logm8/diary-reader synth 200` writes them with ground-truth JSON). Each sheet is deterministic from
  its seed. The mobile tests use one committed fixture (seed 3036) because the pipeline is about 20× slower under
  Jest's Babel transform.

### Comparison rules
- **2026-11-15 — Mandatory items come from the Regulation** (`requirements.ts`, with sources; see
  RULES_SOURCES.md). The rules that apply depend on the **date of the sheet**, not the sheet version: an old sheet
  used after 1 Aug 2026 follows the new rules (NHVR information sheet FAQ).
- **2026-11-15 — Place and odometer are checked at every change in the hour column of the change** (or the column
  before, for a change exactly on the hour).
  - **Same-day rest-to-work change:** reported as "check", not "missing", because REG s16(6) exempts it when the
    place and odometer are unchanged.
  - **Rest that began before midnight:** a rest running from the start of the sheet (midnight) is treated as
    having started the previous day, so it is not exempt.
  - **Odometer:** only required "if an odometer is fitted" (s16(2)(d)); the item notes this.
- **2026-11-15 — Rest drawn on a sheet is treated as stationary rest** for the breach check, because the sheet does
  not record where rest was taken. A false "no 7 h stationary rest" alarm is worse here than in the app, where the
  driver chooses the rest location.
- **2026-11-15 — Breaches visible on the sheet are checked for that one day only** (written-diary rounding, the
  driver's scheme from the profile or the ticked hours option). 7 and 14 day limits need the app log.
- **2026-11-15 — The sheet date comes from the handwritten date** (when a FieldReader is configured and returns
  it), otherwise from today in base time. The driver can change it on the results screen.

## Apple Watch companion (added 2026-11-15, outside the staged spec at the owner's request)

- **2026-11-15 — Apple Watch app added** (owner request: alerts and quick Start/Stop Work/Rest presses). Not in
  SPEC.md §3 build order; recorded here as a scope addition.
- **2026-11-15 — The phone stays the only record keeper.** The watch has no event store. A press is sent to the
  phone (`WCSession.sendMessage` with reply), validated (`parseWatchCommand`), and recorded through the same
  controller path as the phone buttons (`logState`), with the phone's clock, GPS fix and hash chain. Reason: one
  append-only, hash-chained log (SPEC §6); no second clock or merge logic.
- **2026-11-15 — Presses are live only, never queued or back-dated.** If the phone is not reachable, or the phone app
  does not answer in 8 s, the watch shows "use the phone" / "check the phone" and nothing is recorded. Reason: a
  queued press applied later would carry a stale time and skip the driving-lock check at the moment of the press.
  Known edge: a reply that arrives after the 8 s timeout means the press *was* recorded although the watch said to
  check the phone; the next context shows the true state, and a repeat press is refused as "already".
- **2026-11-15 — The driving lock applies to the watch.** The phone pushes `interactionAllowed` and the watch hides the
  buttons while moving; the phone re-checks `isInteractionAllowed(speed)` on every press regardless.
- **2026-11-15 — Sleeper berth (moving) is offered and accepted from the watch for two-up profiles only**, as on the
  home screen.
- **2026-11-15 — Watch alerts are scheduled on the watch** as local notifications at 60/30/15/5/0 min before the
  phone's last computed limit time (`limitAtMs`, only while working), so they still fire with the phone locked or out
  of range. Every new context replaces the schedule; rest clears it. The phone only resends the context on a real
  change (limit moved ≥ 30 s, state, lock, label). The phone's spoken warnings are unchanged.
- **2026-11-15 — Native code:** a local Expo module (`apps/mobile/modules/logm8-watch`, Swift, WatchConnectivity) on the
  phone, and a SwiftUI watchOS 10 target (`apps/mobile/targets/watch`) generated into the Xcode project by
  `@bacons/apple-targets` at `expo prebuild`. Not available in Expo Go; Android and tests use a no-op `WatchPort`.
  The Swift code has no automated tests; see MANUAL_TEST.md.

## UI fixes from the design review (2026-11-16)

No change to `packages/rules-engine`, to any limit or to any counting rule. Owner-directed UI goal.

### History correction
- **2026-11-16 — "Correct" opens a bottom sheet (React Native `Modal`), not a form at the end of the list.** The
  driver always sees it without scrolling. Reason: the old form appeared below up to 40 rows, off screen.
- **2026-11-16 — Nothing is saved on a single tap.** The driver picks a change (start time −15 / −5 / +5 / +15 min,
  work or rest, rest place), sees a preview ("Rest from 07:16, was 07:31"), enters a reason and presses
  "Save correction". Previously each change button saved immediately. The existing tests keep their expected outcomes
  (a correction needs a reason; a correction is one appended event with the corrected time; withdrawing voids the entry
  and keeps the original in the log); they now press the confirm button that the new flow requires.
- **2026-11-16 — A correction cannot move an entry to or before the previous entry, to or after the next entry, or
  into the future** (1 minute margin). Reason: a correction that reorders the record would silently change other
  entries' durations; the driver should correct each entry instead.
- **2026-11-16 — "Withdraw this entry…" is an underlined text link under the main buttons, with its own confirmation
  ("Keep entry" / "Withdraw entry") and still needs a reason.** Previously it was a red solid button next to the
  edits, i.e. the most prominent action.
- **2026-11-16 — History rows show state, start, end (or "now"), rest place and tags (corrected / from a suggestion /
  from the watch), grouped under a base-time day heading (e.g. "Mon 16 Nov"), newest first, up to 60 entries.** A row
  is grouped by the day it starts. Withdrawn entries are not listed (unchanged; they remain in the log and export).
- The event store is unchanged: corrections are appended `correction` events (SPEC §6).

### Colours and contrast
- **2026-11-16 — One work colour (green `#4ADE80`) and one rest colour (blue `#60A5FA`), defined once in
  `apps/mobile/src/components/theme.ts` (`stateColors`).** The phone already used green/blue; the watch used orange for
  work and **green for rest**, the opposite meaning of the phone's green. Green/blue (not orange/green) stays
  distinguishable for red-green colour-vision deficiencies. Light tints are used so that dark text on the buttons
  (11.0:1 and 7.6:1) and the fills on the dark card (9.9:1 and 6.8:1) pass WCAG.
- **2026-11-16 — The watch's colours are generated, not copied.** `pnpm --filter @logm8/mobile watch-colors` writes
  `targets/watch/Theme.swift` from `stateColors`; `__tests__/watchColors.test.ts` fails if the Swift file is stale or
  if another watch Swift file hard-codes a colour.
- **2026-11-16 — `common` styles in theme.ts are plain objects (no `StyleSheet.create`)** so node scripts can import
  the palette. RN's `StyleSheet.create` returns its input unchanged, so rendering is the same.
- **2026-11-16 — Timeline "not recorded" is `#8A94A3` and half-height; "later" is `#232B36`.** Ratios: not recorded vs
  card 5.6:1, vs later 4.7:1. "Not recorded" vs rest is only 1.2:1 by luminance, so it also differs by shape (half
  height) and the legend shows the shape.
- **2026-11-16 — Disabled buttons have no fill, a dashed outline and muted text** (`disabledText` 5.8:1 on the card)
  instead of 40 % opacity. Muted text, border and error colours were lightened slightly. `pnpm --filter @logm8/mobile
  contrast` prints every pair.

### Home
- **2026-11-16 — While resting, the rest button says what it will do:** "Resting: out of vehicle" (disabled) when the
  selected place is the current one, otherwise "Switch to sleeper berth (parked)". The place chips start on the
  current rest place. The prompt reads "Where will you rest?" / "Resting where? Pick another place to switch:".

### Accessibility
- **2026-11-16 — The timeline is one accessible element with a summary label**, e.g. "Today: Rest 00:00 to 00:30,
  then nothing recorded 00:30 to 06:00, then Work 06:00 to now." Future blocks are omitted. The blocks and legend are
  hidden from screen readers; the existing tests read the blocks with RNTL's `includeHiddenElements` (same assertions).
- **2026-11-18 — Per-block `testID` / labels are only set under Jest (`NODE_ENV === 'test'`).** On the Pixel, uiautomator
  still listed 96 labelled block views even though TalkBack ignores them; app builds now render the blocks with no
  id or label, so only the summary element is in the tree. The existing timeline tests keep their assertions.
- **2026-11-16 — Choice chips are radio buttons in a `radiogroup`** (`accessibilityRole="radio"`, `checked` state) with
  a visible radio circle, on Home (rest place), Onboarding (hours option, base state), Settings and the correction sheet.
- **2026-11-16 — Onboarding "I understand" is a full-width primary button** (was a small chip).
- **2026-11-16 — Duplicate titles removed:** History, Settings, Check a diary page and Diary page check no longer
  repeat the navigation title as an H1. Onboarding's nav title is now "Welcome to LogM8" and its H1 is removed.

### iPad
- **2026-11-16 — Wide (two-column) layout from 800 pt (was 840 pt).** Owner requirement: iPad A16 / Air 11" (820 pt)
  and iPad Pro 11" (834 pt) portrait use the wide layout; iPad mini portrait (744 pt) stays single-column. This changes
  two expectations in `tablet.test.tsx` that encoded the old breakpoint (840; 820 and 834 pt single-column). That is a
  requirement change from the owner, not a weakened test: the replacements assert the new behaviour for 744, 820, 834,
  1032 and 1194 pt. Phones in landscape (≥ 800 pt) also get two columns, as before from 840.
- **2026-11-18 — iPad portrait (wide and taller than wide) gets its own arrangement** after owner feedback that the
  first portrait build looked small (two half-width columns filled only the top half of the screen): state and a
  128 pt countdown across the top, then controls | links in two columns (3 : 2), then the full-width 24-hour timeline
  and breaches. Buttons, chips, the state heading and timeline blocks are 1.2× (blocks 1.5×) on tablets (`uiScale`).
  It still counts as the wide layout (`home-wide`, controls in `home-left`).
- **2026-11-16 — In landscape, the 24-hour single-row timeline and the 112 pt countdown need ≥ 1100 pt.** Between 800
  and 1100 pt landscape each column is about 390–500 pt wide, so the timeline keeps two 12-hour rows and the
  countdown is 84 pt.

### Apple Watch
- **2026-11-16 — The resting figure is labelled "Resting for"** (and spoken as such), with the rest place below it.
- **2026-11-16 — Disclaimer uses `.caption2`, the stale-data line uses `.footnote`** (Dynamic Type) instead of 11 pt.
- **2026-11-16 — Watch buttons are full-width capsules in the shared colours with dark text; disabled = dashed outline
  and secondary text.** While resting, the rest button reads "Change rest place".
- **2026-11-16 — Settings shows an "Apple Watch" section on iPhone** (hidden on Android and Expo Go, where there is no
  watch): paired / app installed / reachable, and last sync = the later of the last application-context push and the
  last answered watch press. A new native function `getStatus()` reads `WCSession`; "Check watch again" refreshes.
- **2026-11-16 — mobile-mcp does not list watchOS simulators**, so the watch was installed, launched and screenshotted
  with `xcrun simctl`.

### Tooling
- **2026-11-16 — Jest `testTimeout` raised from 5 s to 20 s in apps/mobile.** With four simulators/emulators running,
  full-controller UI tests took over 5 s and timed out; no expectation was changed.

## Trucking-company field trial

- **2026-11-29 — One trial account per installation.** The first sign-in checks Supabase Auth and the admin-set trial flag. The app stores the account identifier locally so the driver can reopen their own SQLite log offline. Pilot diary photo processing stays local. [Pilot review](PILOT_REVIEW.md)
- **2026-11-29 — Android billing uses the native RevenueCat Test Store in debug builds.** The Expo local module retains the Kotlin integration across prebuilds. A pilot account’s Supabase UUID identifies it in RevenueCat. This lets testers exercise purchases while keeping billing separate from logging and alerts. [Android setup](REVENUECAT_ANDROID.md)
- **2026-11-29 — iOS uses the same RevenueCat Test Store and settings panel.** A Swift implementation in the existing Expo local module uses CocoaPods to match the current iOS workspace. RevenueCat and RevenueCatUI are pinned to 5.105.0. [iOS setup](REVENUECAT_IOS.md)

## Android APK trial release (2026-12-05)

- **2026-12-05 — Named accounts with an access level.** Sign-in now accepts any lowercase username (2–32 chars, `<username>@logm8.example` in Supabase Auth), not only `driver01`–`driver10`. Access comes only from admin-set `app_metadata` (users cannot edit it): `logm8_access: 'full'` gives the full version (no trial labels), `logm8_access: 'trial'` or the older `logm8_trial: true` gives the trial. Any other Auth user is refused. There are no Pro-only features yet, so "full" currently means the same features without trial labelling; future entitlement checks should read the same flag. Owner request: full-version accounts `mum` and `tjksgs` (owner test account; the app has no admin role, so it gets `full`). Provision with `apps/mobile/scripts/provision-account.mts`; credentials stay in the git-ignored `.logm8-pilot/`.
- **2026-12-05 — Supabase public sign-ups disabled** (`auth.enable_signup = false`, pushed with `supabase config push`, remote diff verified empty). Accounts are created only with the admin key. The app is still local-first: no app tables exist in Supabase, so trial logs never leave the phone (Stage 4 sync is not built).
- **2026-12-05 — Android package ID set to `com.thomasdaly.logm8`** (was the placeholder `au.example.logm8`), matching iOS and the proposal in the release design. Changing it after testers install would force a reinstall and lose their local log, so it is fixed before the first APK.
- **2026-12-05 — Release APKs are signed with a dedicated LogM8 upload key**, injected by the `plugins/withReleaseSigning.cjs` config plugin so it survives `expo prebuild --clean`. The keystore and its passwords live only in `.logm8-pilot/` (git-ignored). Losing them means installed APKs cannot be upgraded in place, so the owner must back that folder up. `pnpm --filter @logm8/mobile build:apk` refuses to build without the pilot Supabase settings and verifies the signing certificate.
- **2026-12-05 — Biometric unlock is opt-in and only on app start.** After the first password sign-in, phones with fingerprint/face enrolled ask once "Unlock with fingerprint or face?". Turning it on (here or in Settings) and turning it off both need a successful unlock. The device PIN is accepted as fallback, and "Sign in with password instead" stays available. The lock is applied on a cold start only, not on resume: re-locking mid-shift would hide the countdown and warnings, and the controller (warnings) does not run while locked. Known limitation, as with the sign-in screen: the unlock prompt is shown before the driving lock can apply, so a cold start while moving shows it; testers must open the app while parked.
- **2026-12-05 — Screens pad themselves clear of the Android navigation bar (0.1.1 layout, re-released as 0.1.4).** Android 15+ draws apps edge-to-edge, and on the owner's Galaxy S24 Ultra (3-button navigation) the bottom of screens sat under the bar. `ScreenScroll` adds the bottom and side safe-area insets, the driving lock (no header) adds all four, and the correction sheet adds the bottom inset. Content can scroll behind the bar, and each page ends above it. 0.1.2–0.1.3 instead laid the whole app out above the bar; the owner tested both on the S24 Ultra and chose the 0.1.1 layout, so 0.1.4 restores it (a higher version number so it installs over 0.1.3). Owner requirement: leave the navigation bar to the phone (its own light or dark style).
- **2026-12-05 — The navigation bar re-follows the phone when it switches light/dark while LogM8 is open (0.1.3).** React Native sets the bar's button colour only at launch, and MainActivity handles `uiMode` changes without restarting (a restart would remount the app, re-lock biometrics and restart the warning controller mid-shift). Switching mode with the app open left white buttons on a white bar on the emulator. `plugins/withNavBarFollowsPhoneTheme.cjs` adds `onConfigurationChanged` to MainActivity to re-apply the phone's mode (button colour and the theme's own background behind the bar). The app still never picks its own bar style.

## AFM (transitional) hours (2026-12-06)

- **2026-12-06 — AFM is entered by the driver from their operator's certificate, not built in.** AFM hours are
  operator-specific ("specified in Table 1 of this certificate"), so there is nothing national to hard-code. The
  owner chose an in-app form (over JSON import) in the Table 1 layout. `buildAfmScheme` (pure, rules engine) turns
  the rows into a normal `SchemeDefinition` and runs the same validator as every scheme. This replaces SPEC §4.3's
  "custom scheme loaded from data" for AFM: the data is the form, and the engine still needs no AFM-specific code
  apart from the normal limit below. SPEC §8 "AFM certificate parsing" stays out of scope (no photo or file reading).
- **2026-12-06 — New data field `maxWork.normalLimit` and breach kind `normal_limit`.** Needed for footnote 1 of the
  sample certificate ("Normal operating limit of 14 hours … no more than 3 times in any 7-day period and must not be
  on consecutive days"). It is generic data (minutes, maxTimes, inPeriod, notOnConsecutiveDays) so other
  certificates' versions can be entered. The counting readings are conservative and UNVERIFIED (RULES_SOURCES U11).
  A side effect of "every overlapping period counts" is that a fallback period counted from a short break (only
  when there was no 7 h rest in the previous 24 h, which is already a rest breach) can add an extra "time".
- **2026-12-06 — Leaving AFM needs a 48 h reset rest break (`reset_only`).** Verified: HVNL as in force 31 Jul 2026
  s263(1)(b), continued for existing accreditations by s761. Matches the 2026-11-15 decision that AFM/ACH/exemption
  schemes set `reset_only`.
- **2026-12-06 — No AFM outer-limit check.** The AFM Policy / Standards and Business Rules could not be fetched (NHVR
  403; the Wayback Machine is blocked for the fetch tool) (U10). The outer limits bind the Regulator when approving
  hours, not the driver: under s257–258 the driver's limits are the certificate's hours. The ACA-Fatigue limits seen
  in search results are for a different scheme. Entered hours are only checked for internal consistency.
- **2026-12-06 — Correcting AFM hours is not a change of option.** A later profile with the same option (same scheme
  id, `afm-solo` / `afm-two-up`) but different hours replaces the hours for the whole time under that option. A new
  id per edit would have flagged every typo fix as a switch without a 48 h reset. The trade-off: if an operator's
  hours really change (e.g. on renewal), past days are re-checked against the new hours. Each version stays in the
  append-only log, so the hours in force at any time can still be reconstructed.
- **2026-12-06 — An AFM profile without valid hours is never checked against another option.** `schemeFor` returns
  null and the app shows no countdown rather than silently using Standard Hours. The profile validator stops this
  from being saved.
- **2026-12-06 — History kept for evaluate/forecast now follows the scheme.** `historyDaysFor` = longest period plus
  any normal-limit look-back, plus 3 days (17 days for the existing schemes; 31 for a 28 day AFM row; 11 for the fast
  tier with a 7 day normal limit). The fast tier keeps its 6 day minimum. Desktop timing for a 31 day written
  record: AFM forecast about 300 ms, Standard solo about 210 ms.
- **2026-12-06 — Not supported in the AFM form yet:** long/night work caps, sleeper-berth-while-moving rest for two-up,
  and conditions other than the normal limit. None are on the sample certificate. A certificate that has them
  cannot be fully entered; the app would under-check those conditions. Needs a real two-up or long/night AFM
  certificate before adding.
- **2026-12-06 — RULESET_VERSION 1.0.0 → 1.1.0** (engine logic added: normal limit). The `nhvr-2026-11-15` suffix
  is kept because no NHVR table was re-verified.
- **2026-12-06 — The sample certificate is a grandfathered AFM accreditation (owner confirmed).** Its "Effective
  03/08/2026" date falls after the 1 Aug 2026 commencement, but the owner confirmed the accreditation was in force
  before then, so it is an "existing heavy vehicle accreditation" under HVNL s761 and the pre-reform AFM provisions
  apply until it expires (06/12/2027). The app does not check a certificate's effective date.
- **2026-12-06 — The sample certificate stays in `docs/` as the AFM source.** It names a real operator and
  accreditation number, so the test fixture uses the values only, with a placeholder accreditation number.
- **2026-12-06 — Released as 0.1.5 (versionCode 6): adds AFM (transitional).** Higher version code so it installs
  over 0.1.4 and keeps the local log. The sample AFM certificate is git-ignored (`docs/AFM_COA_*.docx`) on the
  owner's instruction: it names a real operator.
- **2026-12-06 — iOS TestFlight builds come from `build:ios` (`scripts/build-ios-testflight.sh`).** Same shape as the
  APK script: refuses to build without the pilot settings, runs `expo prebuild --clean`, archives with Xcode automatic
  signing for team `M27AQ3S569` (`-allowProvisioningUpdates`), checks the archive's version, build number, bundle ID
  and the embedded watch app, then exports with method `app-store-connect` and uploads. Signing uses the Xcode account
  by default, or an App Store Connect API key from the git-ignored `.logm8-pilot/app-store-connect.env`. Chosen over
  EAS Build so nothing leaves the Mac except the upload to Apple, matching the Android process. `ios.buildNumber` is
  added to app.json and must equal `android.versionCode` (script check + test), so one bump covers both stores.
  Apple counts build numbers per version, so `manageAppVersionAndBuildNumber` is off and app.json stays the source.
- **2026-12-06 — The iOS archive is built unsigned and signed only at export, for App Store distribution.** The
  owner has no iPhone, so the team has no registered device, and Xcode's automatic signing of an archive needs a
  development profile, which needs a device ("Your team has no devices from which to generate a provisioning
  profile"). App Store profiles need none. An unsigned archive carries no entitlements; both targets' entitlements
  are empty today, and the script refuses to build if any `.entitlements` file gains keys. `--no-upload` verifies the
  exported app with `codesign` and checks it is signed by "Apple Distribution".
- **2026-12-06 — Placeholder app icon (`apps/mobile/assets/icon.png`) for iPhone, Apple Watch and Android.** The first
  TestFlight upload was rejected: "A value for the Info.plist key 'CFBundleIconName' is missing in the bundle
  'com.thomasdaly.logm8.watchkitapp'". There was no LogM8 icon at all (iPhone and Android used Expo's default). The
  placeholder is "M8" over a work/rest day bar in the app's own colours (#0B0F14, #4ADE80, #60A5FA), 1024 px, opaque,
  drawn to stay inside the watch's circular mask. Replace it with a designed icon before a public release. The watch
  target points at the same file; its generated asset catalog is git-ignored. `build:ios` now checks both apps carry
  `CFBundleIconName` before export, so a `--no-upload` run catches this.

