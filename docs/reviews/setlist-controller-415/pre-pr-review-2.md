# Pre-PR review: setlist-controller#415 Cut the browser specs that repeat a faster test (re-check)

**Branch:** `setlist-controller-415-browser-specs` vs `origin/main` (merge-base `fae452e13f2820d3b5484c86f72529d53fc9ea75`, Merge pull request #435 from nick-vogel/setlist-controller-414-shared-test-setup)
**Reviewed at:** HEAD `524688ec53be4449b0b90b539dcba9e41aa78a85` (setlist-controller#415 pre-PR review 1 closure), 0 uncommitted files, 0 untracked files, 38 files total vs merge-base, +770 / -1784
**Delta under review:** Re-check of [pre-pr-review-1.md](pre-pr-review-1.md) (added in `0c557ab29b832e5a87f979fd5defed77a4072c6e`, setlist-controller#415 pre-PR review 1). Scope is the single fix commit `2f3f403b4bd67954d343e09f0e5470d258837574` (setlist-controller#415 pre-PR review 1 finding 1: two browser tests read a class name in place of the drawn style), 2 test files (`e2e/producer.spec.ts`, `e2e/timeline-edit.spec.ts`), +6 / -4.
**Reviewed against:** `nick-vogel/setlist-controller#415`, [pre-pr-review-1.md](pre-pr-review-1.md) and its remediation closure (byte-identical to the supplied copy), `.claude/rules/testing.md`, `.claude/rules/public-repository.md`, and `tests-can-go-red`.
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Re-check surface and closure match | Diffed the supplied review doc against `docs/reviews/setlist-controller-415/pre-pr-review-1.md`, ran `git log --reverse --format='%H %s' "$DOC_AT"..HEAD --grep "pre-PR review 1 finding"` from `0c557ab2`, inspected `git show 2f3f403b` and `git show --stat 524688ec` | Supplied copy matches the tracked doc byte for byte. Commit list has one fix commit (`2f3f403b`, +6 / -4 across `e2e/producer.spec.ts` and `e2e/timeline-edit.spec.ts`), matching the closure table exactly. No production or helper files changed. |
| Finding 1 closure (code vs brief and base) | Compared `2f3f403b` against Finding 1's brief and `git diff fae452e1..HEAD -- e2e/producer.spec.ts e2e/timeline-edit.spec.ts` | Exact match. `e2e/producer.spec.ts:5,23,26` restores the test title and before/after `toHaveCSS('border-top-color', 'rgb(229, 72, 77)')`. `e2e/timeline-edit.spec.ts:101,106,111` restores before/during/after `toHaveCSS('opacity', '1')` / `'0.45'` / `'1'`. |
| Finding 1 red-before-green proof | Ran temporary `mktemp -d` Playwright configs against `dist/web` with `page.route('**/*.css')` renaming `.connection.offline` and `.timeline-section.unavailable`, comparing fix parent `2f3f403b^` against HEAD `524688ec` in both `webkit-ipad` and `chromium-android` | Held. On `2f3f403b^`, both targeted tests passed in both browsers (4/4 passed), proving the pre-fix class-name checks missed broken CSS rules. On HEAD `524688ec`, both targeted tests failed in both browsers (4/4 failed): `e2e/producer.spec.ts:26` expected `"rgb(229, 72, 77)"` and received `"rgb(68, 68, 68)"`; `e2e/timeline-edit.spec.ts:106` expected `"0.45"` and received `"1"`. |
| Regression check (parent vs HEAD on normal CSS) | Built with `pnpm build`, ran `e2e/producer.spec.ts` and `e2e/timeline-edit.spec.ts` at `2f3f403b^` (via `mktemp -d` copy) and at HEAD (`pnpm exec playwright test e2e/producer.spec.ts e2e/timeline-edit.spec.ts`) in `webkit-ipad` and `chromium-android` | All 16 tests (8 in `webkit-ipad`, 8 in `chromium-android`) passed on both `2f3f403b^` and HEAD with zero regressions. |
| Default unit and integration suite | `pnpm test` | 155 files passed, 3,741 passed, 6 skipped (3,747 total). |
| Static, config, and private checks | `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD` | All passed (exit 0). |

**Overall:** Finding 1 (MEDIUM) from pre-PR review 1 is closed and proved by execution in both WebKit and Chromium, with zero regressions in either spec file or in the Vitest suite. Finding 2 (LOW) remains intentionally deferred from pre-PR review 1. The branch is ready to open a PR.

## Prior-review closure

1 of 1 fixed finding (the sole MEDIUM blocker) is fully closed; 0 partially fixed; 1 LOW finding intentionally deferred as recorded in the pre-PR review 1 closure table.

| Finding | Severity | Commit | Result |
| --- | --- | --- | --- |
| 1. Offline row and pending-skip button browser tests weakened from computed CSS to class-name checks | MEDIUM | `2f3f403b` (setlist-controller#415 pre-PR review 1 finding 1: two browser tests read a class name in place of the drawn style) | Closed. Restores `toHaveCSS('border-top-color', 'rgb(229, 72, 77)')` in `e2e/producer.spec.ts:23,26` and `toHaveCSS('opacity', '1' / '0.45' / '1')` in `e2e/timeline-edit.spec.ts:101,106,111`. Proved red on broken stylesheet selectors and green on intact styles in both `webkit-ipad` and `chromium-android`. |
| 2. Walked-past `switchToTimeline` and context-cleanup duplicates in files this branch edited | LOW | Not fixed | Deferred per pre-PR review 1 closure table; non-blocking. |

## Approach decisions

- Carried forward from [pre-pr-review-1.md](pre-pr-review-1.md): a browser test that shows how a state looks reads the computed style (`toHaveCSS` / `getComputedStyle`), not the DOM class name.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **Held: pre-PR review 1 Finding 1 (`2f3f403b`)** - Both restored computed-style assertions fail in WebKit and Chromium when `.connection.offline` or `.timeline-section.unavailable` stops applying and pass when the stylesheet is intact, with all 16 tests in `e2e/producer.spec.ts` and `e2e/timeline-edit.spec.ts` still green.

## Minor / nits

None.

## Test quality

- **Tests modified in scope:** 2 Playwright tests (`e2e/producer.spec.ts:5-27`, `e2e/timeline-edit.spec.ts:95-113`).
- **Red-before-green:** Both verified failing against broken `.connection.offline` and `.timeline-section.unavailable` stylesheet rules in WebKit and Chromium, where the fix parent `2f3f403b^` passed.
- **Tautology / `tests-can-go-red` shapes found:** 0 in the re-check scope.

## Before opening the PR

- **CI readiness:** `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `pnpm test`, and Playwright on `e2e/producer.spec.ts` and `e2e/timeline-edit.spec.ts` all pass at HEAD.
- **Commit hygiene:** Working tree had 0 uncommitted changes at review start; only this review doc (`docs/reviews/setlist-controller-415/pre-pr-review-2.md`) is untracked after review. Commit messages follow the repo's voice with no AI attribution and no private terms.
- **Likely reviewer asks:** None blocking; pre-PR review 1 Finding 2 (LOW, three helper-extraction leftovers) can stay deferred or be tracked as a follow-up.

## Verdict

**Ready to open a PR.** Zero CRITICAL, HIGH, MEDIUM, or LOW findings from this re-check. The sole MEDIUM blocker from pre-PR review 1 is closed and verified in both browsers, with no regressions.
