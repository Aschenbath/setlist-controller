# Pre-PR review: setlist-controller#394 read a picture's hue for less CPU

**Branch:** `setlist-controller-394-compute-wins` vs `origin/main` (merge-base `6e9c7091b0ca445e5d09e22046cabbf82e915070`, `Merge pull request #393 from nick-vogel/setlist-controller-326-range-fixes`)
**Reviewed at:** HEAD `9894e21a68591b8f1a5ee542f1a0413dd181a64b` (`setlist-controller#394 read a picture's hue for less CPU`) + 0 files with uncommitted changes, 0 untracked files at start, 2 files total, +51 / −22
**Reviewed against:** `nick-vogel/setlist-controller#394`, PR `nick-vogel/setlist-controller#395`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, `~/.claude/rules/`, `~/.claude/docs/review/rules/`. No `CONTEXT.md`, ADRs, plan docs, or prior review docs exist for `#394`. Run with `--fresh`.
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini Neon (High)) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Typecheck | `pnpm typecheck` | Pass (exit 0) |
| Lint | `pnpm lint` | Pass (exit 0) |
| Config validation | `pnpm check:config` | Pass (`connections-production.json`, `connections-dev.json`, `pedal.json`) |
| Private-terms guard (commits & diff) | `pnpm check:private --range origin/main..HEAD` | Pass (exit 0, private terms file loaded) |
| Private-terms guard (PR #395 title & body) | `gh pr view 395 ... \| pnpm check:private --stdin` | Pass (exit 0) |
| Production web build | `pnpm build` (`vite build`) | Pass (exit 0, 104 ms) |
| Targeted lights suites | `pnpm exec vitest run test/set-builder-lights-pictures.test.ts test/set-builder-lights-first-run.test.ts test/set-builder-lights-chain.test.ts test/set-builder-lights-config.test.ts` | Pass (4 files, 185 tests passed in 14.34 s) |
| Full default test suite | `pnpm test` | Pass (146 files, 4,158 passed, 7 skipped in 130.94 s) |
| Differential equivalence (`BASE` vs `HEAD`) | Temp-dir Node harness importing `git show 6e9c7091:src/set-builder/colour.ts` and working tree `src/set-builder/colour.ts` across all 11 repo PNG fixtures, empty/odd-length/subarray/alpha edge cases, 200 exact float64 luminance-collision matrices (from 38,807 collision groups) mixed with opaque black and transparent pixels, 15 black+transparent trailing-zero mixes, counts 1..105, 2,000 seeded random/dark/near-grey/banded pictures, and `colourAt` over `h = -360..720` | **0 mismatches across 2,350 `pictureHue` inputs and 219 `colourAt` inputs** |
| Floating-point square equivalence | Node check of `(d ** 2) === (d * d)` over 2,000,000 random `byte - sum / joined` differences | **0 differences** |
| CPU speedup (`BASE` vs `HEAD`) | Temp-dir Node benchmark (warmed): 5 passes over all 11 decoded fixture PNGs; per-fixture pass; 10 passes solid 400×225; 2 passes solid 1920×1080; 10 passes two-band 400×225 | Fixtures (5×11): 2,161.8 ms → 303.1 ms (**7.13×**; per non-empty fixture 4.64×–8.66×); solid 400×225: 112.6 ms → 45.8 ms (**2.46×**); solid 1920×1080: 501.2 ms → 217.3 ms (**2.31×**); two-band 400×225: 103.2 ms → 28.5 ms (**3.63×**) |
| Tautology audit (Phase 4.5) | Checked `git diff --name-status 6e9c7091` | Skipped: branch adds or modifies no test files |
| Base-checkout vitest run | Not run | Out of scope for non-Claude reviewer (`git worktree add` not used); BASE equivalence and speed were verified directly via `git show` into `mktemp -d` |
| Extra & E2E suites | `pnpm test:contract`, `pnpm test:skill`, `pnpm test:scripts`, `pnpm test:e2e` | Not run locally (excluded from default `pnpm test`; CI's `extra` job runs the first three, and no web UI or script changed) |

**Overall:** Both deliverables of `setlist-controller#394` hold. `pictureHue` in `src/set-builder/colour.ts` is bit-for-bit behaviourally identical to `$BASE` across all 11 repository PNG fixtures and 2,339 adversarial synthetic inputs while cutting CPU time by 7.1× on the fixture set (and 2.3×–3.6× even on worst-case solid/two-band inputs), and `.claude/rules/testing.md` rule 6 clearly states the load-flake reproduction bounds without contradicting existing rules. No confirmed defects were found.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `pixelAt` trailing-zero safety on `luminances` (`src/set-builder/colour.ts:37,48-55`) — `luminances` has length `rgba.length >> 2` with zeros past `count` when transparent pixels are present, but `ordered` is `luminances.slice(0, count).sort()`; when `ordered[place] === 0`, `before = place - ordered.indexOf(0)` guarantees at least `before + 1` opaque zero-luminance pixels exist in `luminances[0..count-1]`, so the forward `indexOf` loop always stops at `pixel < count`. Confirmed mathematically and across 15 black+transparent and 200 collision+black+transparent differential cases (0 mismatches).
- `pixelAt` tie-breaking equivalence vs `$BASE`'s `(a, b) => luminance(a) - luminance(b) || a - b` (`src/set-builder/colour.ts:48-55`) — `Float64Array.prototype.sort()` sorts numerically ascending, all luminances are finite in `[0, 255]` so `L(a) - L(b)` never overflows or underflows to zero for distinct values, and scanning `luminances` forward by `before` occurrences reproduces picture-order (`places[pixel]` ascending) tie-breaking exactly. Confirmed across 200 exact float64 luminance-collision matrices and 2,139 other synthetic inputs (0 mismatches).
- `pixelAt` repeated `indexOf` loop on flat/solid/checkerboard images (`src/set-builder/colour.ts:51-53`) — `pixel` advances monotonically past each match so total work is `O(count)`, not `O(count²)`. On the worst fixture (`v1_presentation_5A606BC5-9279-4509-983E-88092AE567F0_thumbnail_36.png`), `pixelAt` took 1.83 ms and total `pictureHue` was 4.64× faster than `$BASE` (14.9 ms vs 69.0 ms); even on a synthetic 1920×1080 solid image, `HEAD` was 2.31× faster than `$BASE` (108.7 ms vs 250.6 ms per pass).
- `byRed * byRed` vs `(rgba[at] - red) ** 2` in k-means distance (`src/set-builder/colour.ts:74-77`) — checked over 2,000,000 random `byte - sum / joined` values in Node 24 with 0 floating-point differences, and all 2,350 differential `pictureHue` calls matched `$BASE`.
- `rgba.length >> 2` signed 32-bit shift, odd buffer lengths, and `Buffer.subarray()` offsets (`src/set-builder/colour.ts:36-39`) — for `rgba.length = 4k + r` (`0 <= r <= 3`), `rgba.length >> 2 === k` matches the loop's exact iteration count `at + 3 < rgba.length`, and indexing `rgba[at]` respects `Buffer.subarray` offsets (tested). Signed overflow requires `rgba.length >= 2 GiB` (537 megapixels), which has no real user path (ProPresenter thumbnails are 400×225, 360 KB).
- `sums.subarray(group * 4, group * 4 + 4)` and empty-group preservation (`src/set-builder/colour.ts:86-89`) — `sums` has length `GROUPS * 4 = 20`, so every `group` in `0..4` yields 4 IEEE-754 float64 values `[red, green, blue, joined]` and preserves `colour` unchanged when `joined === 0`, matching `$BASE`.
- `comments-must-be-load-bearing` on `src/set-builder/colour.ts:34-35,46-47,61-63` — all three updated comment blocks explain non-obvious constraints (why typed arrays and flat stride-3/stride-4 layouts are used to avoid per-pixel allocations, and the luminance tie-breaking invariant) and accurately match the code.
- `whole-surface-of-a-change` across `src/` and `.claude/rules/testing.md` — `pictureHue` is called at one site (`src/set-builder/lights.ts:503`), no other pixel-hue/sorting loop exists in `src/`, and `.claude/rules/testing.md` rule 6 fits cleanly alongside rules 1–5 with no conflicting guidance elsewhere.
- `public-repository.md` compliance — author/committer uses GitHub noreply email, no em-dashes or private terms appear in the diff, commit message, or PR #395 (`pnpm check:private` passed on both `--range origin/main..HEAD` and `--stdin`).

## Minor / nits

- `src/set-builder/colour.ts:51-53`: `pixelAt` calls `luminances.indexOf(luminance, pixel + 1)` once per earlier tied pixel; a plain `for (let pixel = 0; pixel < count; pixel += 1)` scan avoids per-match `indexOf` dispatch on flat/checkerboard frames (1.05 ms vs 1.83 ms on `thumbnail_36.png`) and bounds the scan explicitly by `count`.
- `src/set-builder/colour.ts:87`: `sums.subarray(group * 4, group * 4 + 4) as unknown as [number, number, number, number]` uses a double type cast where direct indexing (`sums[base]!`..`sums[base + 3]!`) avoids both the cast and the subarray allocation (at most 100 calls per `pictureHue`, negligible cost).

## Test quality

Branch adds no tests (Phase 4.5 skipped). Existing lights suites (`test/set-builder-lights-pictures.test.ts`, `test/set-builder-lights-first-run.test.ts`, `test/set-builder-lights-chain.test.ts`, `test/set-builder-lights-config.test.ts`: 185 tests) pin the behaviour end-to-end, and the BASE-vs-HEAD differential harness confirmed 0 mismatches across 2,350 inputs.

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, `pnpm check:private --stdin` (PR #395), `pnpm build`, and `pnpm test` (146/146 files, 4,158 passed, 7 skipped) are all green at `9894e21a`. Not run locally: `pnpm test:contract`, `pnpm test:skill`, `pnpm test:scripts` (run in CI's `extra` job) and `pnpm test:e2e`.
- **Commit hygiene:** Working tree was clean at `9894e21a` (`setlist-controller#394 read a picture's hue for less CPU`); only this review doc (`docs/reviews/setlist-controller-394/pre-pr-review-1.md`) was added.
- **Likely reviewer asks:** PR #395 is already open and its `Measured` and `Risk` sections refer to "the 33 fixture pictures, one pass", whereas the repository contains 11 PNG files under `test/fixtures/propresenter/2026-11-12/`. Under `measured-claims`, clarify in PR #395's body whether that count was 3 passes over the 11 committed PNGs (or name the larger set if extra local fixtures were included).

## Verdict

**Ready to open a PR / merge as-is (0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW).** No code or rule findings block PR #395.
