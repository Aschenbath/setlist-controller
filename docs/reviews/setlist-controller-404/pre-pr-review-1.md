# Pre-PR review: setlist-controller#404 remove unnecessary React effects

**Branch:** `setlist-controller-404-page-effects` vs `origin/main` (merge-base `b54883f764c683a5b37708a9c2eda238d49fa65a`, "Merge pull request #399 from nick-vogel/setlist-controller-396-six-shards")
**Reviewed at:** HEAD `1628b2cec8803f4bea9e050a42000eba2f5d5005` (`setlist-controller#404 Keep a hold under way when its callback changes`) + 0 files with uncommitted changes, 0 untracked files at start, 13 files total, +127 / -124
**Reviewed against:** `nick-vogel/setlist-controller#404`, parent epic `nick-vogel/setlist-controller#401`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, global review rules (`comments-must-be-load-bearing`, `tests-state-a-rule`, `leave-the-code-better`, `tests-can-go-red`, `whole-surface-of-a-change`, `test-every-fallback-path`, `nearest-in-repo-precedent`, `card-is-one-link`)
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini Neon (High)) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Typecheck, lint, config, and public-repo guard | `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD` | Pass (all four exited 0) |
| Full default unit/integration suite | `pnpm test` | Pass (156 files, 4158 passed, 7 skipped, 0 failed) |
| Production web bundle + Playwright specs named in `#404` | `pnpm build && npx playwright test e2e/timeline.spec.ts e2e/timeline-seek.spec.ts e2e/stop.spec.ts e2e/setup.spec.ts e2e/safe-mode.spec.ts e2e/messages.spec.ts` (both `webkit-ipad` and `chromium-android`) | Pass (111 passed, 1 skipped, 0 failed; the single skip is the Chromium-only CDP touch test on WebKit) |
| Additional affected Playwright specs (`HoldRowButton`, device `hello`, Timeline Edit mode) | `npx playwright test e2e/atem.spec.ts e2e/devices.spec.ts e2e/timeline-edit.spec.ts` (both `webkit-ipad` and `chromium-android`) | Pass (28 passed, 0 failed) |
| React 19.3 `onScrollEnd` and `useEffectEvent` runtime check | Inspected installed `node_modules/react-dom/cjs/react-dom-client.{development,production}.js`, `@types/react`, and Playwright `coreBundle.js` (`page.clock.install`/`pauseAt`) | Pass (`onScrollEnd` registers non-delegated `scrollend` directly on the element; `useEffectEvent` updates its internal ref on commit and only throws if called during render; `page.clock.install()` + `pauseAt()` patches `setTimeout` on the live page) |
| Effect inventory and whole-surface caller check | `git grep` for `useEffect`/`useLayoutEffect` at `b54883f7` vs `HEAD`, plus all callers of `useHold`, `connectToServer`, `introduce`, `keep`, `SETUP_API`, `scrollend`, and `ResizeObserver` | Pass (28 effects at `b54883f7` reduced to 23 at `HEAD`; all 6 items in `#404` accounted for; all 3 `useHold` callers and all `connectToServer` callers updated cleanly) |
| Commit hygiene and public-repo check | Inspected commit authors/committers on all 7 commits (`4b2d15d6`..`1628b2ce`) and scanned added lines for em-dashes | Pass (all 7 commits use GitHub noreply address; zero em-dashes in added lines) |
| Tautology audit: base-checkout execution oracle | Running new tests in a `git worktree add` at `b54883f7` | Not run (`git worktree add` is excluded by non-Claude reviewer rules); audited analytically by reading every added/modified test against `b54883f7` |
| Extra suites (`test:contract`, `test:skill`, `test:scripts`) | Out of scope for browser-side React effect changes | Not run (no server/hardware contract, skill, or install-script files touched) |

**Overall:** All seven commits (`4b2d15d6`, `86642493`, `eecdaf2b`, `9776012d`, `1765514f`, `26acb50c`, `1628b2ce`) cleanly deliver `setlist-controller#404`, removing five redundant React effects and hardening `useHold` with `useEffectEvent` while preserving page behaviour across both WebKit and Chromium. Every static check, the full 156-file Vitest suite, and all nine relevant Playwright browser specs pass with zero confirmed defects. The branch is ready to open a PR as-is.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `web/src/TimelineView.tsx:257` (`finishPointer` calling `scheduleAutoReturn()` unconditionally after dropping `followingRef`) - cleared: every path that sets `following` to `false` while Live plays (`peekSong`, `onPointerMove`, `onScroll`) either passes through `onPointerDown` (which calls `clearAutoReturn()`) or calls `clearAutoReturn()`/`scheduleAutoReturn()` directly, so a stray timer from a tap while already following cannot fire prematurely after a later detach, and calling `setFollowing(true)` while `following` is already `true` is a React no-op.
- `web/src/TimelineView.tsx:460` (`onScrollEnd={onScrollEnd}` replacing `scroll.addEventListener('scrollend', ...)`) - cleared: verified in `node_modules/react-dom` 19.3.0 that `onScrollEnd` registers `listenToNonDelegatedEvent("scrollend", domElement)` directly on the node (non-bubbling, safe no-op on Safari < 18.2 where the 150ms `SCROLL_SETTLE_MS` timer stands in), and `e2e/timeline-seek.spec.ts:124` proved it fires on both WebKit and Chromium with the page clock paused.
- `web/src/TimelineView.tsx:120-125` (`playing` moved from `playingRef` `useEffect` into `latest` `useLayoutEffect`) - cleared: `latest.current` updates synchronously during layout commit (strictly earlier than the old `useEffect`), and all call sites (`scheduleAutoReturn` lines 151 and 154) read `latest.current.playing`.
- `web/src/TimelineView.tsx:88` (dropping `if (typeof ResizeObserver === 'undefined') return;`) - cleared: Safari added `ResizeObserver` in 13.1 / iPadOS 13.4, well before the repo's Safari < 15.4 compatibility baseline; SSR unit tests (`renderToStaticMarkup`) do not run `useEffect`; and `e2e/timeline.spec.ts:397` continues to cover a throwing `ResizeObserver`.
- `web/src/Setup.tsx:135-162` (`JoinCodes` calling `useSetupPoll<SetupInfo>(SETUP_API)` with optional `ms`) - cleared: `if (ms !== undefined && next.kind !== 'refused')` skips scheduling `setTimeout` when `ms` is omitted, `{ cache: 'no-store' }` avoids stale setup info across restarts, and `e2e/setup.spec.ts` passes on both browsers.
- `web/src/App.tsx:559-586` and `web/src/server-connection.ts:38-181` (`hello: () => latestHello()` callback replacing `connection.keep()` and dropping `socketPath` from the `introduce` effect) - cleared: each socket `open` invokes `hello?.()` to fetch the newest `DeviceHello` (including `dismissed` IDs from other tabs or tapped while offline), `introduce(next)` sends immediately only when `socket` is open (and any change made while connecting/waking is picked up on the new socket's `open`), and `e2e/messages.spec.ts` and `e2e/devices.spec.ts` pass on both browsers.
- `web/src/hold.ts:137-169`, `web/src/StopButton.tsx:8`, `web/src/TimelinePauseButton.tsx:31`, `web/src/ConnectionsPanel.tsx:364` (`useHold` wrapping `onComplete` with `useEffectEvent` and removing `useCallback` at all three call sites) - cleared: verified `useEffectEvent` updates its ref on commit and never resets the `useEffect([enabled])` hold timer on re-render; all three `useHold` callers across the repo were updated together; and `e2e/stop.spec.ts:42`, `e2e/safe-mode.spec.ts`, and `e2e/atem.spec.ts:72` pass on both browsers.
- `web/src/ConnectionsPanel.tsx:321` (`PickQuestion` `Escape` listener `useEffect` depending on inline `onCancel`) - cleared as out of scope: pre-existing, not one of the six effects targeted by `#404`, and outside the lines changed in `ConnectionsPanel.tsx`.

## Minor / nits

- `e2e/setup.spec.ts:143-154` waits 500ms (`await page.waitForTimeout(500)`) to verify `/api/setup` is read once; that reliably catches a missing `ms !== undefined` guard (`setTimeout(read, undefined)` loops at 0ms) or a fast poll like `PEDAL_POLL_MS` (250ms), though not a hypothetical 1000ms+ poll. Acceptable tradeoff against `.claude/rules/testing.md` rule 4.
- `e2e/stop.spec.ts:42` explicitly triggers a mid-hold snapshot on `StopButton` (and `e2e/atem.spec.ts:72` spans 1-second ATEM recording ticks on `HoldRowButton`), while `e2e/safe-mode.spec.ts` does not push a mid-hold position snapshot on `TimelinePauseButton`; all three share `useHold`, so the mechanism is covered.

## Test quality

Tests added: 4 new Playwright tests (`e2e/setup.spec.ts:143`, `e2e/stop.spec.ts:42`, `e2e/timeline-seek.spec.ts:124`, `e2e/timeline.spec.ts:234`) plus 3 updated unit tests (`test/server-connection.test.ts:202-238`). Base-checkout execution oracle: not run (`git worktree add` excluded by non-Claude reviewer rules). Tautology shapes found: 0. Removal tests found: 0.

Analytically against `b54883f7`:
- The 3 updated unit tests in `test/server-connection.test.ts` exercise the new `hello` option directly and would fail against `b54883f7`.
- The 4 new Playwright tests assert live behaviour invariants that this behaviour-preserving refactoring (`#401`/`#404`) must keep intact, so they would pass at `b54883f7` by design while going red if the corresponding refactor regresses (dropping `ms !== undefined` in `useSetupPoll`, breaking `useEffectEvent` in `useHold`, breaking React `onScrollEnd` wiring so only the 150ms fallback runs, or breaking native-scroll detach/auto-return in `TimelineView`). None are tautologies or removal tests.

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, `pnpm test` (156/156 files), and all 9 relevant Playwright specs across `webkit-ipad` and `chromium-android` are green.
- **Commit hygiene:** Working tree had 0 uncommitted changes at review start; all 7 commits are scoped to `setlist-controller#404`, use the GitHub noreply address, and carry clear single-purpose diffs.
- **Likely reviewer asks:** None beyond confirming the review doc itself if committed.

## Verdict

**Ready to open a PR as-is (0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW).** No blockers or follow-up tickets required.
