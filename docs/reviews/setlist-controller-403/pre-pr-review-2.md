# Pre-PR review: setlist-controller#403 leader page iPadOS 15 compatibility (adversarial)

**Branch:** `setlist-controller-403-leader-page-ipados15` vs `origin/main` (merge-base `172f133a55081bd0334bae51b955530d08350170`, "Merge pull request #400 from nick-vogel/setlist-controller-396-fake-eos-nodelay")
**Reviewed at:** HEAD `fd3656e835dee9e2be74a17a0db9a7b12f009414` (`setlist-controller#403 pre-PR review 1`) + 0 files with uncommitted changes, 0 untracked files at start, 5 files total (+146 / -5 including `docs/reviews/setlist-controller-403/pre-pr-review-1.md`; 4 code/config/test files, +40 / -5: `eslint.config.js`, `src/shared/section-step.ts`, `test/section-step.test.ts`, `web/src/PedalSetup.tsx`)
**Reviewed against:** `nick-vogel/setlist-controller#403`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-27
**Reviewer:** Gemini Neon (High), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Full unit test suite | `pnpm test` | Pass (156 files, 4159 passed, 7 skipped) |
| Targeted section-step suite | `pnpm exec vitest run test/section-step.test.ts` | Pass (24 tests passed) |
| Static checks and public-repository guard | `pnpm lint`, `pnpm typecheck`, `pnpm check:private --range 172f133a55081bd0334bae51b955530d08350170..HEAD`, commit author/committer noreply check on `d2635c6a`, `d966e3f0`, `fd3656e8` | Pass (all exited 0; all commits use GitHub noreply) |
| Attack 1: Differential parity of `src/shared/section-step.ts` (`stepTarget`, `countInStep`) on `HEAD` vs `BASE` (`172f133a`) | Node harness comparing `HEAD` and `BASE` across 14,736 cases (5 song shapes, all skip bitmasks, indexes `-1..sections.length + 2`, both directions, both `across` values, `next` variants) | **Held** |
| Attack 2: Non-integer and extreme `index` inputs (`2.5`, `0.5`, `NaN`, `-Infinity`, `Infinity`) into `lastPlayedBefore` | Node probe plus caller trace of `src/server/playback-controller.ts:2431-2465` (`nowPlaying`), `src/shared/command.ts:63`, and `web/src/section-state.ts:44-52` | **Cleared** |
| Attack 3: Safari 15.3 simulation on `src/shared/section-step.ts` and `web/src/section-state.ts` | Node run deleting `Array.prototype.{at,findLast,findLastIndex,toReversed,toSorted,toSpliced,with}` and `Array.fromAsync`, then calling `stepTarget`, `countInStep`, `firstSection`, `lastSection`, `sectionAfterSkip`, and `sectionControlState` (Setlist, Timeline, held count-in) | **Held** |
| Attack 4: Red-before-green and throw-safety of `test/section-step.test.ts` (`withoutFindLastIndex`) | Node check running the test assertions against `BASE` (`172f133a`) without `findLastIndex`, plus throwing inside `withoutFindLastIndex` and asserting identical descriptor restoration | **Held** |
| Attack 5: `web/src/PedalSetup.tsx` under Safari 15.3 simulation, frozen `monitor`, repeated renders, and edge lengths | Narrowed Vitest run comparing `BASE` (`172f133a`) vs `HEAD` with all post-Safari-15.3 array methods deleted, `Object.freeze` on `pedal.monitor`, repeated renders on the same prop reference, empty monitor, and single-entry monitor | **Held** |
| Attack 6: Live Playwright WebKit end-to-end attack on Leader Setlist, Leader Timeline, and Setup MIDI monitor | Standalone Playwright WebKit script against `e2e/rig.ts` and built `dist/web`, injecting `addInitScript` to delete `Array.prototype.{at,findLast,findLastIndex,toReversed,toSorted,toSpliced,with}`, TypedArray variants, `String.prototype.at`, and `Array.fromAsync`, exercising Previous over a skipped section, Timeline view, and Setup MIDI monitor | **Held** |
| Attack 7: Exhaustive AST audit of all browser code (`web/`, `src/shared/`, and built bundle `dist/web/assets/index-DKToDC10.js`) | TypeScript compiler AST walk over all 77 transitive source files from `web/src/main.tsx` plus AST walk of `dist/web/assets/index-DKToDC10.js` checking all array, string, object, and regex features absent from Safari 15.3 | **Held** |
| Attack 8: `eslint.config.js` positive and negative enforcement across syntax forms and file globs | `eslint --stdin` probes across `web/src/*.{ts,tsx}`, `src/shared/*.ts`, and `src/server/*.ts` covering `.at`, `.findLast`, `.findLastIndex`, `.toReversed`, `.toSorted`, `.toSpliced`, optional chaining (`?.`), destructuring, and bracket access (`["findLastIndex"]`) | **Held** |
| Attack 9: `eslint.config.js` guard for `Array.fromAsync` (Safari 16.4) | TypeScript compiler check against repo `tsconfig.json` (`"lib": ["ES2024", "DOM", "DOM.Iterable"]`) on `Array.fromAsync(a)` in `web/src/` | **Cleared** |
| Attack 10: `eslint.config.js` guard for `Array.prototype.with` (Safari 16.0 / iPadOS 16) | Executed `node docs/reviews/setlist-controller-403/repro/eslint-allows-array-with.mjs` against `eslint.config.js` and `tsconfig.json` | **Broke** (LOW) |

**Overall:** Every runtime change in `src/shared/section-step.ts` and `web/src/PedalSetup.tsx`, the new regression test in `test/section-step.test.ts`, and all three acceptance criteria of `setlist-controller#403` held under differential testing, AST auditing of all 77 transitive browser files and the built bundle, and live Playwright WebKit execution with all post-Safari-15.3 array methods removed. One LOW break was proved in `eslint.config.js`: commit `d966e3f0` added the iPadOS 16 Change-Array-by-Copy guard (`toReversed`, `toSorted`, `toSpliced`) but omitted the fourth method in that same ES2023 group (`Array.prototype.with`), which `tsconfig.json` (`ES2024`) allows and `eslint` passes. Because no file in `web/` or `src/shared/` calls `.with` today, this is a non-blocking follow-up.

## Confirmed Issues

### 1. `eslint.config.js` omits `Array.prototype.with` from its iPadOS 16 array-method guard - LOW
- **Location:** `eslint.config.js:24-40`
- **Attribution:** Introduced (partial guard in commit `d966e3f0`, `setlist-controller#403 Reverse the MIDI monitor without toReversed, which came with iPadOS 16, and lint against its like`; `git show 172f133a55081bd0334bae51b955530d08350170:eslint.config.js` restricted only `at`, and `git log --oneline --reverse -S'toReversed' 172f133a55081bd0334bae51b955530d08350170..HEAD` starts at `d966e3f0`, which added three of the four ES2023 Change-Array-by-Copy methods from Safari 16.0 and omitted `with`).
- **Real-world trigger:** A future edit in `web/` or `src/shared/` calls `Array.prototype.with` (accepted by `tsc` because `tsconfig.json:5` enables `"lib": ["ES2024", "DOM", "DOM.Iterable"]`), passes `pnpm lint`, ships, and throws `TypeError` on an iPad running iPadOS 15.x, blanking the page. No file in `web/` or `src/shared/` calls `.with` on this branch, so no live user hits a failure today (LOW, capped: upgrade to HIGH if any browser code calls `.with(`, check via `git grep '\.with(' web/ src/shared/`).
**Evidence** - `eslint.config.js:30-39`:
```js
      'no-restricted-properties': [
        'error',
        { property: 'at', message: 'Index the array instead: Safari before iPadOS 15.4 has no Array.prototype.at.' },
        { property: 'findLast', message: 'Loop over the array instead: Safari before iPadOS 15.4 has no Array.prototype.findLast.' },
        { property: 'findLastIndex', message: 'Loop over the array instead: Safari before iPadOS 15.4 has no Array.prototype.findLastIndex.' },
        { property: 'toReversed', message: 'Reverse a copy instead: Safari before iPadOS 16 has no Array.prototype.toReversed.' },
        { property: 'toSorted', message: 'Sort a copy instead: Safari before iPadOS 16 has no Array.prototype.toSorted.' },
        { property: 'toSpliced', message: 'Splice a copy instead: Safari before iPadOS 16 has no Array.prototype.toSpliced.' },
      ],
```
**Failure mode** - `const a: number[] = [1, 2]; export const x = a.with(0, 9);` in `web/src/_probe_with.ts` or `src/shared/_probe_with.ts` passes `tsc` (0 diagnostics) and passes `eslint` (0 `no-restricted-properties` errors), while throwing `TypeError` when `Array.prototype.with` is absent (Safari before iPadOS 16). Proved by `node docs/reviews/setlist-controller-403/repro/eslint-allows-array-with.mjs`, which fails on `fd3656e8` with `AssertionError: Expected eslint.config.js to reject Array.prototype.with in web/src/_probe_with.ts, got 0 errors`.
**Recommended fix**
```diff
--- a/eslint.config.js
+++ b/eslint.config.js
@@ -35,6 +35,7 @@ export default defineConfig(
         { property: 'toReversed', message: 'Reverse a copy instead: Safari before iPadOS 16 has no Array.prototype.toReversed.' },
         { property: 'toSorted', message: 'Sort a copy instead: Safari before iPadOS 16 has no Array.prototype.toSorted.' },
         { property: 'toSpliced', message: 'Splice a copy instead: Safari before iPadOS 16 has no Array.prototype.toSpliced.' },
+        { property: 'with', message: 'Copy and set the index instead: Safari before iPadOS 16 has no Array.prototype.with.' },
       ],
     },
   },
```
**Remediation brief**
- **Design intent:** `eslint.config.js:23-40` guards all browser-executed code (`web/**/*.{ts,tsx}` and `src/shared/**/*.ts`) against every `Array.prototype` / TypedArray method permitted by `tsconfig.json`'s `ES2024` lib (`lib.es2022.array.d.ts` and `lib.es2023.array.d.ts`) that Safari before iPadOS 15.4 (`at`, `findLast`, `findLastIndex`) or iPadOS 16 (`toReversed`, `toSorted`, `toSpliced`, `with`) lacks. Because `no-restricted-properties` matches bare property names without type info, restricting `with` would also flag any future non-array object method named `.with` in `web/` or `src/shared/`, the same trade-off already accepted for `at`, `findLast`, `findLastIndex`, `toReversed`, `toSorted`, and `toSpliced`.
- **Full surface:** `eslint.config.js:30-38`. (`git grep '\.with\b' src/ web/ test/` confirms zero existing occurrences in the repo; running ESLint with this rule added produces 0 errors across `web/` and `src/shared/`.)
- **Must preserve:** All six existing restricted properties (`at`, `findLast`, `findLastIndex`, `toReversed`, `toSorted`, `toSpliced`) and their messages on `files: ['web/**/*.{ts,tsx}', 'src/shared/**/*.ts']`; `src/server/` and `test/` remain unrestricted (Node >= 24); `pnpm lint`, `pnpm typecheck`, and `pnpm test` stay green.
- **Do not touch:** `src/shared/section-step.ts` (held across 14,736 differential cases and WebKit Safari 15.3 simulation; non-integer/`Infinity` index cleared by upstream callers), `web/src/PedalSetup.tsx` (held under frozen-array and repeated-render Safari 15.3 simulation), `test/section-step.test.ts` (held under red-before-green and throw-restoration checks), and `Array.fromAsync` (cleared by `tsconfig.json` `ES2024` lib). See Reviewed and Dismissed.
- **Proof:** `node docs/reviews/setlist-controller-403/repro/eslint-allows-array-with.mjs` (fails on `fd3656e8`, must exit 0 after the fix), followed by `pnpm lint`.

## Reviewed and Dismissed

- held: Attack 1 (`src/shared/section-step.ts` differential parity vs `BASE` `172f133a`) - `stepTarget` and `countInStep` matched `BASE` identically across all 14,736 tested combinations (5 song templates including empty, Count Off, Pad, Pad Out; all skip bitmasks; indexes `-1..sections.length + 2`; both directions; both `across` values; `next` variants), with 0 diffs.
- cleared: Attack 2 (`src/shared/section-step.ts:100`, non-integer or `Infinity` `index` into `lastPlayedBefore`) - while synthetic `index = 2.5` or `Infinity` would diverge or hang `for (let at = index - 1; at >= 0; at--)`, `src/server/playback-controller.ts:2449-2451` (`nowPlaying`) only emits in-bounds integer section indexes from `findLastIndex`, and `src/shared/command.ts:63` validates `Number.isInteger(section)` before `waitingJump` is ever set; no caller can pass a non-integer or non-finite index.
- held: Attack 3 (`src/shared/section-step.ts` and `web/src/section-state.ts` under Safari 15.3 simulation) - deleting `Array.prototype.{at,findLast,findLastIndex,toReversed,toSorted,toSpliced,with}` and `Array.fromAsync` still produced exact results across `stepTarget`, `countInStep`, `firstSection`, `lastSection`, `sectionAfterSkip`, and `sectionControlState` (Setlist, Timeline, and held count-in).
- held: Attack 4 (`test/section-step.test.ts:162-179`, `withoutFindLastIndex` red-before-green and throw-safety) - against `BASE` (`172f133a`), both `stepTarget` and `countInStep` threw `TypeError: song.sections.findLastIndex is not a function` when `findLastIndex` was deleted, and throwing inside `withoutFindLastIndex` restored the exact original property descriptor on `Array.prototype.findLastIndex`.
- held: Attack 5 (`web/src/PedalSetup.tsx:79` under Safari 15.3 simulation and concurrency/re-render safety) - `BASE` (`172f133a`) threw on missing `Array.prototype.toReversed`, while `HEAD` rendered newest-first across repeated renders with a frozen `pedal.monitor` array without mutating it, and handled empty and single-entry monitors cleanly with all post-Safari-15.3 array methods deleted.
- held: Attack 6 (live Playwright WebKit against built `dist/web` without post-Safari-15.3 array methods) - Leader Setlist view opened with playhead in `Chorus` after skipped `Verse`, Previous was enabled and jumped to `Intro` (passing over skipped `Verse`), Timeline view rendered with 0 failures, and Setup MIDI monitor rendered newest-first, all with 0 `pageerror` events.
- held: Attack 7 (AST audit of all 77 transitive browser source files and compiled `dist/web/assets/index-DKToDC10.js`) - zero calls to `at`, `findLast`, `findLastIndex`, `toReversed`, `toSorted`, `toSpliced`, `with`, `fromAsync`, `Object.hasOwn`, `structuredClone`, `randomUUID`, `groupBy`, ES2025 Set methods, class static blocks, or Safari 15.3-unsupported regex flags/lookbehinds appear anywhere in `web/`, `src/shared/`, or the built bundle (including React 19 and `uqr`), and no file outside `web/` or `src/shared/` is imported by `web/src/main.tsx`.
- held: Attack 8 (`eslint.config.js:24-40` enforcement on restricted methods and syntax forms) - `eslint` rejected `.at`, `.findLast`, `.findLastIndex`, `.toReversed`, `.toSorted`, and `.toSpliced` across `web/**/*.{ts,tsx}` and `src/shared/**/*.ts`, including optional chaining (`?.findLastIndex`), destructuring (`const { findLastIndex } = a`), and bracket notation (`a["findLastIndex"]`), while leaving `src/server/` unrestricted.
- cleared: Attack 9 (`tsconfig.json:5`, `Array.fromAsync` in `web/` and `src/shared/`) - `tsconfig.json` sets `"lib": ["ES2024", "DOM", "DOM.Iterable"]`, so `pnpm typecheck` already fails on `Array.fromAsync` with `Property 'fromAsync' does not exist on type 'ArrayConstructor'`.

## Verdict

**Ready to merge with follow-up: 1 LOW break (follow-up), 0 CRITICAL, 0 HIGH, 0 MEDIUM (no merge blockers).**
