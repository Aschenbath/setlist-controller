# Pre-PR review: setlist-controller#407 cut copied markup, styles and dead code in the pages

**Branch:** `setlist-controller-407-page-cuts` vs `origin/main` (merge-base `966e76fe288f464c1783e5abf03baed00d547b57`, "Merge pull request #419 from nick-vogel/setlist-controller-404-page-effects")
**Reviewed at:** HEAD `87b491b25f8e47aea69a4a660194b41d61f8fd81` (`setlist-controller#407 Drop the page callbacks' memo and pass the now-playing panel its part of the snapshot`) + 0 files with uncommitted changes, 0 untracked files at start, 27 files total, +272 / -676
**Reviewed against:** `nick-vogel/setlist-controller#407`, parent epic `nick-vogel/setlist-controller#401`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, global review rules (`comments-must-be-load-bearing`, `tests-state-a-rule`, `leave-the-code-better`, `tests-can-go-red`, `whole-surface-of-a-change`, `test-every-fallback-path`, `nearest-in-repo-precedent`, `card-is-one-link`)
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini Neon (High)) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Typecheck, lint, config, and public-repo guard | `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD` | Pass (all four exited 0) |
| Full default unit/integration suite | `pnpm test` | Pass (156 files, 4165 passed, 7 skipped, 0 failed) |
| Production web bundle + affected Playwright specs | `pnpm build && npx playwright test e2e/chart-settings.spec.ts e2e/chart-key.spec.ts e2e/chart-numbers.spec.ts e2e/setup.spec.ts e2e/stage-status.spec.ts e2e/devices.spec.ts e2e/messages.spec.ts e2e/producer.spec.ts e2e/timeline.spec.ts e2e/timeline-step.spec.ts e2e/now-playing.spec.ts e2e/pedal-monitor.spec.ts` (both `webkit-ipad` and `chromium-android`) | Pass (134 passed, 0 failed) |
| Differential harness on pure modules (`device-settings.ts`, `timeline-model.ts`) | Compared `git show 966e76fe:...` against HEAD in a temporary directory outside the repo across storage matrices (valid, empty, invalid, `undefined`, throwing) and timeline layout matrices (empty, mixed-meter with gaps/pad/open end, overlapping songs) | Pass (99/99 storage checks and 45/45 timeline matrices byte-identical, excluding the 5 intentionally removed unread layout fields) |
| Stylesheet selector and cascade audit | Programmatically diffed parsed CSS declarations and per-class rule ordering between `966e76fe:web/src/styles.css` and HEAD, verified zero `@media` rules, and checked every specificity `(0,2,0)` rule for `background`, `opacity`, and `cursor` | Pass (zero unintended cascade or computed-style changes across all moved/merged/removed selectors) |
| Whole-surface caller and symbol check | `git grep` for deleted pickers, removed timeline fields (`endBeat`, `hasEnd`, `setStartBeat`, `setEndBeat`), `timeline-waveform-layer`, `-webkit-overflow-scrolling`, `stage-status-state-stopped`, `flag-problems`/`pedal-problems`/`connection-problems`, and every callback whose `useCallback` was dropped | Pass (zero dangling references; no dropped `useCallback` or `useMemo` enters any `useEffect`/`useLayoutEffect`/`useMemo` dependency list; `onTipShown` and `send` kept `useCallback`) |
| Commit hygiene and public-repo check | Inspected commit authors/committers on all 6 commits (`ecc9bb6f`..`87b491b2`) and scanned added lines for em-dashes | Pass (all 6 commits use the GitHub noreply address; zero em-dashes in added lines) |
| Tautology audit: base-checkout execution oracle | Branch adds no new tests (only adapts 4 existing test files) | Not applicable (0 tests added; all 4 modified test files inspected against `966e76fe`) |
| Extra suites (`test:contract`, `test:skill`, `test:scripts`) | Out of scope for browser-side page refactoring | Not run (no server/hardware contract, skill, or install-script files touched) |

**Overall:** All six commits (`ecc9bb6f`, `41c8ee7b`, `58087d7e`, `c92df445`, `29a64187`, `87b491b2`) cleanly deliver `setlist-controller#407`, removing 404 net lines of duplicated pickers, status panels, problem lists, buttons, redundant style rules, unread timeline layout fields, unnecessary `useCallback`/`useMemo` wrappers, and non-load-bearing comments. Static checks, the full 156-file Vitest suite, 134 Playwright browser tests across WebKit and Chromium, a differential harness on `device-settings.ts` and `timeline-model.ts`, and a full CSS selector/cascade diff all passed with zero confirmed defects. The branch is ready to open a PR as-is.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `web/src/styles.css:685-716` (merging `:active` rules for `.jump-target`, `.refresh`, `.connection-button`, `.timeline-edit` and `.unavailable` rules for `.refresh`, `.connection-button`, `.safe-mode-toggle`, `.timeline-play`, `.timeline-pause`, `.timeline-edit` higher in the file) - cleared: programmatic diff of `966e76fe:web/src/styles.css` against HEAD confirmed every `(0,2,0)` state rule (`.section-control.on`, `.jump-target.current`, `.connection-button.hold-required`, `.timeline-edit.on`) still follows `:active` as before, and no later rule at specificity `>= (0,2,0)` sets `opacity` or `cursor` on any of those buttons.
- `web/src/styles.css:163,175,204` (removing `border-bottom-color` from `.stage-status-server-lost`/`.stage-status-live-lost` and removing `.stage-status-state-stopped`) - cleared: `border-color` in the same `(0,1,0)` rule already sets `border-bottom-color` (and `.stage-status.sticky` at `(0,2,0)` already took precedence on sticky headers before this branch), and `.stage-status-state-stopped` repeated `.stage-status-state`'s exact `border-color: #444`, `background: #2a2a2a`, and `color: #ccc`.
- `web/src/FlagsSetup.tsx:30` and `web/src/PedalSetup.tsx:36,62` (sharing `ConnectionProblems`, switching `FlagsSetup` from `flag-problems`/`flag-problem` to `connection-problems`/`connection-problem`, and adding `connection-problem` on `PedalSetup`'s `<li>` elements) - cleared: `.connection-problems, .pedal-problems, .pedal-source-problems` has identical visual styles (`flex-basis: 100%` is a no-op inside block `.setup-section`), `.connection-problem + .connection-problem` preserves the `0.25rem` spacing across all three lists, neither `.connection .connection-problems` nor `.setup-connections .connection-problems` matches `FlagsSetup`, no e2e spec queries `.flag-problems` or global `.connection-problems`, and `test/pages.test.ts:890,898` was updated to match.
- `web/src/App.tsx:91-153` and `web/src/TimelineView.tsx:76` (dropping `useCallback` on 10 page callbacks and `useMemo` on `activeLoop`) - cleared: traced every consumer (`DeviceNameField`, `PartPicker`, `SettingPicker`, `ChartView`, `LeaderViewSwitcher`, `TimelineBoundary`, `TimelineView`, `MessageBanner`); none puts these callbacks in a `useEffect`, `useLayoutEffect`, or `useMemo` dependency array, while `onTipShown` (used in `AutoLockTip`'s `useEffect([onShown])`) and `send` kept `useCallback`. `activeLoop` is read only in JSX (`TimelineView.tsx:600-605`).
- `web/src/App.tsx:430`, `web/src/Setup.tsx:47`, and `web/src/NowPlaying.tsx:17-36` (`<NowPlaying {...snapshot} />` and passing `snapshot` directly to `timeLeft`) - cleared: inspected `Snapshot` and `ProducerSnapshot` in `src/shared/snapshot.ts`; neither carries `key`, `ref`, or `children`, `NowPlaying` never spreads `snapshot` onto DOM elements, and `timeLeft` (`web/src/durations.ts:55`) destructures only its `Playhead` fields.
- `web/src/SettingPicker.tsx` replacing `CapoPicker`, `ChordNamesPicker`, `DisplayPicker`, `FontSizePicker`, and `ViewPicker` - cleared: all five call sites (`web/src/App.tsx:374-377`, `web/src/ChartView.tsx:156`) emit identical `*-picker`, `*-picker-label`, and `*-select` classes, labels, and option values, including numeric capo values `0..7` (`e2e/chart-key.spec.ts` and `e2e/chart-settings.spec.ts` pass on both browsers). `PartPicker` stays separate because its value is `Part | null` with an explicit empty `"No part"` option.
- `web/src/Setup.tsx:56-68,190-218` (`StatusPanel<T>` replacing four status panel components) - cleared: `api`, `ms`, `id`, `title`, `noun`, `className` (`"devices"` on Devices, `"setup-section"` on the other three), and loading/refused/failed copy match byte-for-byte, and `useSetupPoll` depends only on `[api, ms]`, so inline `children` render props do not reset polling.
- `web/src/StageStatusLine.tsx:13-22` (sharing `stage-status-state` and `stage-status-message` spans while keeping `server-lost` on its own `role="status"` element) - cleared: DOM order is identical for all five `StageStatus` kinds, and the load-bearing comment on line 13 explains why `server-lost` stays separate for screen-reader live-region announcement.
- `web/src/SectionControls.tsx:44-56`, `web/src/TimelineView.tsx:617-619`, `web/src/DevicesPanel.tsx:58`, and `web/src/ProducerMessages.tsx:52,91-100` (`SectionButton` and `RowButton` reuse) - cleared: class names, `aria-pressed`, `disabled`, and `onClick` behaviour match before and after; `DevicesPanel`'s `Reload` button keeps its own `<button>` for the extra `device-reload` class (`margin-left: auto`).
- `web/src/device-settings.ts`, `web/src/timeline-model.ts`, and `web/src/TimelineView.tsx:361` (`readKey`/`storeKey`, gap `pushSpan`, removed unread layout fields, `jumpTargetName`) - cleared: differential harness against `966e76fe` passed 99/99 storage checks and 45/45 timeline layout matrices with zero divergence, `git grep` confirmed zero references to `endBeat`, `hasEnd`, `setStartBeat`, `setEndBeat`, and `jumpTargetName(set, jump)` matches the previous inline jump-target expression for every `jump` state.
- `web/src/TimelineView.tsx:558`, `web/src/styles.css:2058`, `test/timeline.test.ts:294`, and `e2e/timeline.spec.ts:147` (removing the empty `.timeline-waveform-layer` placeholder span, its CSS rule, and its two test assertions) - cleared: the span held no content and no code read or rendered into it; removing it changes no visible output or behaviour.

## Minor / nits

- `web/src/device-settings.ts:133-139`: `readTipShown` keeps its own `try/catch` instead of `readKey(storage, TIP_KEY) !== null` (which would also return `true` for `undefined` when storage is missing or throws); leaving the inverted fallback explicit is readable and harmless.
- `web/src/FlagsSetup.tsx:30` vs `web/src/PedalSetup.tsx:36,62`: `PedalSetup` passes explicit `pedal-problems` / `pedal-source-problems` classes to `ConnectionProblems` (so unit tests can distinguish the two lists in one section), while `FlagsSetup` uses the default `connection-problems` class; styles are identical and no test queries `.connection-problems` across the whole setup page.

## Test quality

Branch adds no tests (0 new tests; 4 existing test files updated to match removed `.timeline-waveform-layer`, renamed `NowPlaying` prop `timings` -> `songTimings`, and `FlagsSetup`'s `connection-problems`/`connection-problem` classes). Base-checkout execution oracle: not applicable. Tautology shapes found: 0. Removal tests found: 0 (`test/pages.test.ts:890` `expect(markup).not.toContain('connection-problems')` replaces the pre-existing `flag-problems` check asserting no problem list renders when `problems` is empty).

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, `pnpm test` (156/156 files, 4165 passed), `pnpm build`, and 12 affected Playwright specs (134/134 passed across `webkit-ipad` and `chromium-android`) are green.
- **Commit hygiene:** Working tree had 0 uncommitted changes at review start; all 6 commits are scoped to `setlist-controller#407`, use the GitHub noreply address, and carry clear single-purpose diffs.
- **Likely reviewer asks:** None beyond confirming the review doc itself if committed.

## Verdict

**Ready to open a PR as-is (0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW).** No blockers or follow-up tickets required.
