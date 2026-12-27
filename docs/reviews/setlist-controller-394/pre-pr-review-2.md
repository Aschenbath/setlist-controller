# Pre-PR review: setlist-controller#394 compute wins (adversarial)

**Branch:** `setlist-controller-394-compute-wins` vs `origin/main` (merge-base `6e9c7091b0ca445e5d09e22046cabbf82e915070`, "Merge pull request #393 from nick-vogel/setlist-controller-326-range-fixes")
**Reviewed at:** HEAD `e20d956f1e9aa356bd3d7a6c5fe8f6166ba9d97f` (`setlist-controller#394 pre-PR review 1`) + 0 files with uncommitted changes, 0 untracked files at start, 3 files total, +118 / -22 (2 code/rule files +51 / -22 excluding `pre-pr-review-1.md`)
**Reviewed against:** `nick-vogel/setlist-controller#394`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-27
**Reviewer:** Gemini Neon (High), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Targeted lights suites | `pnpm exec vitest run test/set-builder-lights-pictures.test.ts` and `pnpm exec vitest run test/set-builder-lights-first-run.test.ts test/set-builder-lights-chain.test.ts test/set-builder-lights-config.test.ts` | Pass (4 files, 185 tests passed) |
| Typecheck, lint, private-terms guard | `pnpm typecheck`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD` | Pass (all three exited 0) |
| Attack 1: `pictureHue` output equivalence against `BASE` across fixtures, luminance collisions, and fuzzing | Differential Node harness comparing `BASE` (`6e9c7091`) and `HEAD` (`e20d956f`) over all 11 fixture PNGs in `test/fixtures/propresenter/2026-11-12/`, 40 distinct-RGB exact luminance collision pairs mixed with transparent and opaque-black pixels, and 3,000 randomized fuzz images | **Held** |
| Attack 2: `pictureHue` CPU and wall-time speedup across realistic and worst-case shapes | `process.cpuUsage()` and `performance.now()` benchmarks of `BASE` vs `HEAD` across all 11 fixture PNGs (15 iterations each) plus synthetic 400x225 solid, 2-colour checkerboard, gradient, random noise, 99.999%-transparent (1 opaque pixel), and 1920x1080 solid-colour (2M pixels) buffers | **Held** |
| Attack 3: IEEE-754 `x ** 2` vs `x * x`, k-means ties, and threshold boundaries | Bitwise `Object.is(x ** 2, x * x)` check across 1,018,250 values in `[-255, 255]` plus 25 adversarial images (equidistant midpoints, 20 permutations of an 8-way exact luminance collision with black and transparent pixels, exact `DARK`/`COLOURED` boundaries, and 359.76-degree wrap to 0) | **Held** |
| Attack 4: Short/unaligned buffers, non-zero `byteOffset` subarrays, non-opaque alphas, and buffer immutability | Differential run on buffer lengths `0..20`, `Buffer.subarray(16, 216)`, alphas `0..254`, and byte-equality check before/after each call | **Held** |
| Attack 5: `rgba.length >> 2` signed 32-bit shift at `>= 2 GiB` | Verified `0x80000000 >> 2 === -536870912` and traced reachability through `src/set-builder/lights.ts:503` and `src/set-builder/propresenter.ts:100` | **Cleared** |
| Attack 6: Reentrancy and shared mutable state | Static check of module-level state in `src/set-builder/colour.ts` plus 50 interleaved reverse-order rounds across 6 distinct images | **Held** |
| Attack 7: `decodePng` -> `pictureHue` failure/edge PNGs | Synthetic valid 8-bit RGBA PNGs (`0x0`, `1x1` transparent, `1x1` red, `1x1` grey) decoded by `src/set-builder/png.ts` and passed to `BASE` and `HEAD` `pictureHue` | **Held** |
| Attack 8: Caller contract, `colourAt` parity, and whole-surface check | `git grep` for all `pictureHue`/`colour.ts` callers, `colourAt` parity across 32 `(hue, saturation)` pairs, and all 4 lights suites | **Held** |
| Attack 9: `.claude/rules/testing.md` Rule 6, comment hygiene, and public-repository rules | Issue `#394` acceptance check, repo grep for conflicting load-flake guidance, comment audit on `src/set-builder/colour.ts`, commit author email check, and `pnpm check:private --range origin/main..HEAD` | **Held** |

**Overall:** Commit `9894e21a` (`setlist-controller#394 read a picture's hue for less CPU`) held under every executed attack across equivalence, CPU reduction, edge inputs, concurrency, failure paths, caller contracts, and ticket/rule promises. Every fixture PNG, luminance collision, fuzz case, and adversarial tie returned the exact same result as `BASE` (`6e9c7091`) while using 4x to 9x less CPU on the fixture PNGs (and 2.3x to 2.5x less CPU even on solid-colour worst cases for `pixelAt`). No breaks were proved.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Attack 1 (`pictureHue` equivalence against `BASE`) - 0/11 fixture PNG mismatches (`made-black-noise.png`, `made-black-red-speckle.png`, `made-teal-dark-shadow.png` -> `184`, `made-transparent.png`, `placeholder-with-marks-14-13.png`, `145FCEE7` -> `25`, `1A0F6B8F`, `3CE373C7` -> `41`, `5A606BC5_0` -> `192`, `5A606BC5_36`, `939B9443` -> `6`), 0/40 exact luminance collision mismatches (with mixed transparent pixels and opaque-black trailing-zero interactions), and 0/3000 randomized fuzz mismatches across 10 distributions.
- held: Attack 2 (`pictureHue` CPU reduction against `BASE`) - `HEAD` used 0.11x to 0.25x of `BASE` CPU across all 11 fixture PNGs (for example `1A0F6B8F` placeholder 114.3 ms vs 959.9 ms = 0.12x; `made-black-noise.png` 158.1 ms vs 1022.7 ms = 0.15x; `5A606BC5_36` checkerboard 186.6 ms vs 912.5 ms = 0.20x; `3CE373C7` 51.2 ms vs 331.3 ms = 0.15x), 0.44x on 400x225 solid colour (69.0 ms vs 156.9 ms), 0.41x on 1920x1080 solid colour (336.8 ms vs 830.6 ms), 0.11x on 400x225 gradient, and 0.10x on 400x225 random noise; only a synthetic 99.999%-transparent 1-opaque-pixel buffer was slightly slower (+0.09 ms/call from upfront typed-array allocation), and ProPresenter thumbnails are always 100% opaque (`test/fixtures/propresenter/README.md`).
- held: Attack 3 (IEEE-754 `x ** 2` vs `x * x`, k-means ties, and boundaries) - 0/1,018,250 bitwise differences between `x ** 2` and `x * x` in `[-255, 255]`, and 0/25 mismatches across equidistant-midpoint ties, 20 permutations of an 8-way exact luminance collision mixed with black and transparent pixels, `DARK = 20` / `COLOURED = 0.05` exact boundaries and one step below each, and 359.76-degree wrap to 0.
- held: Attack 4 (edge buffer lengths, `byteOffset` subarrays, non-opaque alphas, immutability) - 0 mismatches and 0 buffer mutations across lengths `0, 1, 2, 3, 4, 5, 6, 7, 8, 12, 16, 19, 20`, `Buffer.subarray(16, 216)`, and all 255 non-opaque alphas (`0..254`).
- cleared: Attack 5 (`src/set-builder/colour.ts:36-37`, `src/set-builder/lights.ts:501-505`, `src/set-builder/propresenter.ts:100`) - `rgba.length >> 2` goes negative only at `rgba.length >= 2^31` (537+ megapixels); the sole caller `lights.ts:503` passes only ProPresenter's `?quality=400&thumbnail_type=png` thumbnails (400x225 = 360,000 bytes) inside a `try/catch`, so a 2 GiB buffer is a manufactured input with no real path.
- held: Attack 6 (reentrancy and shared mutable state) - `src/set-builder/colour.ts` holds only read-only module constants (`GROUPS`, `LARGE`, `COLOURED`, `DARK`, `STARTS`, `ROUNDS`), and 50 interleaved reverse-order rounds across 6 images produced 0/300 discrepancies.
- held: Attack 7 (`decodePng` -> `pictureHue` edge PNGs) - valid `0x0`, `1x1` transparent, `1x1` red, and `1x1` grey 8-bit RGBA PNGs decoded by `src/set-builder/png.ts` returned `undefined`, `undefined`, `0`, and `undefined` identically on `BASE` and `HEAD` with no throws.
- held: Attack 8 (caller contract and whole surface) - `src/set-builder/lights.ts:11,503` is the sole caller of `pictureHue`, no other module duplicates the hue/k-means computation, `colourAt` matched `BASE` across all 32 tested `(hue, saturation)` pairs, and all 185 tests across the four lights suites passed.
- held: Attack 9 (`.claude/rules/testing.md` Rule 6, comment hygiene, public-repository rules) - Rule 6 fulfills `#394`'s acceptance criterion with a two-step workflow (slow the step in-test first; only if needed, one copy, at most half the cores, `trap` cleanup, five minutes max), no repo doc contradicts it, the new comments in `src/set-builder/colour.ts` are load-bearing and match the code, commit authors/committers (`9894e21a`, `e20d956f`) use the GitHub noreply address, and `pnpm check:private --range origin/main..HEAD` exited 0.

## Verdict

**Ready to merge: no proven break (0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW).**
