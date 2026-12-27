# Pre-PR review: setlist-controller#403 leader page iPadOS 15 compatibility

**Branch:** `setlist-controller-403-leader-page-ipados15` vs `origin/main` (merge-base `172f133a55081bd0334bae51b955530d08350170`, "Merge pull request #400 from nick-vogel/setlist-controller-396-fake-eos-nodelay")
**Reviewed at:** HEAD `d966e3f0efe797ab911231edaafc3880562ae51a` (`setlist-controller#403 Reverse the MIDI monitor without toReversed, which came with iPadOS 16, and lint against its like`) + 0 files with uncommitted changes, 0 untracked files at start, 4 files total (`eslint.config.js`, `src/shared/section-step.ts`, `test/section-step.test.ts`, `web/src/PedalSetup.tsx`), +40 / -5
**Reviewed against:** `nick-vogel/setlist-controller#403` ("The leader page breaks on iPadOS 15.0 to 15.3"), `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, `~/.claude/rules/`, `~/.claude/docs/review/rules/` (no plan/spec docs or prior review docs in `docs/reviews/setlist-controller-403/`)
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini Neon) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Typecheck, lint, config, private-terms, build | `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, `pnpm build` | Pass (all five exited 0; bundle built 89 modules cleanly) |
| Unit tests for section stepping and pages | `pnpm exec vitest run test/section-step.test.ts test/pages.test.ts test/section-navigation.test.ts test/section-skip.test.ts test/timeline-step.test.ts` | Pass (5 files, 257 tests passed: 24 + 178 + 22 + 7 + 26) |
| Differential parity (`BASE` vs `HEAD`) on `src/shared/section-step.ts` | Node script in `mktemp -d` comparing `git show 172f133a:src/shared/section-step.ts` against `HEAD` across 4 songs (Count Off, skipped runs, all-skipped, empty), indices `-2..sections.length+3`, both directions, `across` false/true, `countInStep`, and `now=null` positions | Pass (456/456 integer-index cells identical; non-integer `2.5`/`4.5` diverged only on manufactured inputs not produced by any caller) |
| Base-oracle test audit (Phase 4.5) | Ran `withoutFindLastIndex` logic against `git show 172f133a:src/shared/section-step.ts` (in `mktemp -d`, no `git worktree add`) and inspected new test against all tautology and removal-test shapes | Pass (both `stepTarget` and `countInStep` threw `TypeError: song.sections.findLastIndex is not a function` at `BASE` and returned expected targets at `HEAD`; full base-checkout Vitest run not executed because non-Claude reviews avoid `git worktree add`) |
| `PedalSetup` runtime probe without `toReversed` | Loaded `/src/PedalSetup.tsx` via Vite SSR `ssrLoadModule`, rendered with `Array.prototype.toReversed` intact vs deleted, and checked input array order | Pass (HTML identical, newest-first order preserved, `pedal.monitor` unmutated) |
| ESLint rule enforcement probes | Piped `.at`, `.findLast`, `.findLastIndex`, `.toReversed`, `.toSorted`, `.toSpliced`, `.with`, `?.findLastIndex`, and `["findLastIndex"]` through `pnpm exec eslint --stdin` for `web/src/__probe__.ts`, `src/shared/__probe__.ts`, and `src/server/__probe__.ts` | 6 of 7 ES2022/ES2023 `Array.prototype` methods caught in `web/` and `src/shared/` (including optional chaining and bracket access) and allowed in `src/server/`; `.with` passed with 0 errors (Finding 1) |
| Whole-surface Safari 15.3 scan of `web/`, `src/shared/`, and built bundle | Grepped all `.method(` and global/static calls in `web/` and `src/shared/`, checked all imports stay within `web/`, `src/shared/`, `react`, and `uqr`, scanned `dist/web/assets/index-DKToDC10.js` for ES2022+ array/object/set/promise/RegExp APIs and parsed it with TypeScript `ScriptTarget.ES2021` | Pass (0 Safari 15.4+ array/JS API calls in source or bundle; 0 ES2021 parse diagnostics) |
| Full E2E Playwright suite (`pnpm test:e2e`) and full Vitest suite (`pnpm test`) | Not run (E2E launches browser/server rigs; narrowed to the 5 affected Vitest suites plus build/typecheck/lint) | Not run (noted as CI/local pre-commit gate) |

**Overall:** Both commits (`d2635c6a` and `d966e3f0`) cleanly meet all three acceptance criteria of `setlist-controller#403`: `src/shared/section-step.ts` and `web/src/PedalSetup.tsx` replace `findLastIndex` and `toReversed` with behaviour-identical iPadOS 15.0-compatible code, no Safari 15.4+ array method remains in `web/`, `src/shared/`, or the built Vite bundle, and `eslint.config.js` blocks `at`, `findLast`, `findLastIndex`, `toReversed`, `toSorted`, and `toSpliced`. The single confirmed issue is a LOW lint-coverage gap: `eslint.config.js` omits `Array.prototype.with`, the fourth ES2023 change-array-by-copy method that also arrived in iPadOS 16 and is enabled by `tsconfig.json`'s `ES2024` lib. The branch is ready to open a PR as-is with a follow-up (or after folding in the one-line `with` restriction).

## Confirmed Issues

### 1. `eslint.config.js` omits `Array.prototype.with` from the iPadOS 16 array-method restriction — LOW
- **Location:** `eslint.config.js:24-38`
- **Attribution:** Introduced (`git show 172f133a:eslint.config.js` restricted only `at`; `git log --oneline --reverse -S'toReversed' 172f133a..HEAD` shows commit `d966e3f0` added `toReversed`, `toSorted`, and `toSpliced` as "toReversed and its like" from iPadOS 16).
- **Real-world trigger:** No file in `web/` or `src/shared/` calls `.with(...)` today (0 source matches and 0 built-bundle matches), so no user hits a failure now. A future change in `web/` or `src/shared/` calling `arr.with(index, value)` would pass both `pnpm typecheck` (`tsconfig.json:4` enables `"lib": ["ES2024", "DOM", "DOM.Iterable"]`, which includes `lib.es2023.array.d.ts`'s `Array.prototype.with`) and `pnpm lint`, then throw a `TypeError` on Safari/iPadOS 15.x because `Array.prototype.with` shipped alongside `toReversed`, `toSorted`, and `toSpliced` in Safari 16.0. Capped at LOW because there is no current caller and no active user path; would upgrade to HIGH if any code in `web/` or `src/shared/` calls `.with(` (check via `git grep -n '\.with(' -- web/ src/shared/`).

**Evidence** — `eslint.config.js:24-38`:
```js
    // The code the leader iPad and the band's phones run. Safari before iPadOS 15.4 has no
    // Array.prototype.at, findLast or findLastIndex, and a call to one blanked the leader page
    // (setlist-controller#45, setlist-controller#403). toReversed and its
    // like came with iPadOS 16.
    files: ['web/**/*.{ts,tsx}', 'src/shared/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { property: 'at', message: 'Index the array instead: Safari before iPadOS 15.4 has no Array.prototype.at.' },
        { property: 'findLast', message: 'Loop over the array instead: Safari before iPadOS 15.4 has no Array.prototype.findLast.' },
        { property: 'findLastIndex', message: 'Loop over the array instead: Safari before iPadOS 15.4 has no Array.prototype.findLastIndex.' },
        { property: 'toReversed', message: 'Reverse a copy instead: Safari before iPadOS 16 has no Array.prototype.toReversed.' },
        { property: 'toSorted', message: 'Sort a copy instead: Safari before iPadOS 16 has no Array.prototype.toSorted.' },
        { property: 'toSpliced', message: 'Splice a copy instead: Safari before iPadOS 16 has no Array.prototype.toSpliced.' },
      ],
    },
```

**Failure mode** — Piping `export const f = (xs: number[]) => xs.with(0, 1);` into `pnpm exec eslint --stdin --stdin-filename web/src/__probe__.ts` exits 0 with zero diagnostics, whereas `.toReversed`, `.toSorted`, and `.toSpliced` all fail with `no-restricted-properties`. Because `tsconfig.json` uses `"lib": ["ES2024", ...]`, TypeScript accepts `.with(...)` in browser-bundled files, leaving the fourth ES2023 change-array-by-copy method unguarded (`whole-surface-of-a-change`).

**Recommended fix**
```diff
--- a/eslint.config.js
+++ b/eslint.config.js
@@ -34,6 +34,7 @@ export default defineConfig(
         { property: 'toReversed', message: 'Reverse a copy instead: Safari before iPadOS 16 has no Array.prototype.toReversed.' },
         { property: 'toSorted', message: 'Sort a copy instead: Safari before iPadOS 16 has no Array.prototype.toSorted.' },
         { property: 'toSpliced', message: 'Splice a copy instead: Safari before iPadOS 16 has no Array.prototype.toSpliced.' },
+        { property: 'with', message: 'Copy and replace the element instead: Safari before iPadOS 16 has no Array.prototype.with.' },
       ],
     },
   },
```

**Remediation brief**
- **Design intent:** `eslint.config.js` guards every `Array.prototype` method that `tsconfig.json`'s `ES2024` lib permits but Safari 15.0 to 15.3 lacks (`at`, `findLast`, `findLastIndex` from Safari 15.4; `toReversed`, `toSorted`, `toSpliced`, and `with` from Safari 16.0) across the browser-executed files (`web/**/*.{ts,tsx}` and `src/shared/**/*.ts`), while leaving Node-only server/builder/test files unrestricted. Note that `no-restricted-properties` matches any `.with` or `['with']` property access in those folders; if a future non-array type intentionally defines a `.with` property, lint will surface it explicitly rather than letting `Array.prototype.with` ship silently.
- **Full surface:** `eslint.config.js:34-38` (single rule block; `git grep -n '\.with[^a-zA-Z0-9_]' -- web/ src/shared/` and `git grep -n "['\"]with['\"]" -- web/ src/shared/` both confirmed 0 existing uses).
- **Must preserve:** All six existing restricted properties (`at`, `findLast`, `findLastIndex`, `toReversed`, `toSorted`, `toSpliced`), the exact `files: ['web/**/*.{ts,tsx}', 'src/shared/**/*.ts']` scope (so `src/server/**`, `src/set-builder/**`, `src/fake-live/**`, and `test/**` remain unrestricted), and clean `pnpm lint` on the repository.
- **Do not touch:** `src/shared/section-step.ts:100-106`, `test/section-step.test.ts:162-179`, `web/src/PedalSetup.tsx:76`, and `vite.config.ts` (all Reviewed and Dismissed below).
- **Proof:**
  - Red before fix (exits 0 instead of failing lint): `printf 'export const f = (xs: number[]) => xs.with(0, 1);\n' | pnpm exec eslint --stdin --stdin-filename web/src/__probe__.ts`
  - Green after fix: the same command exits 1 reporting `no-restricted-properties` for `'with'`, and `pnpm lint` exits 0 across the repo.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `src/shared/section-step.ts:100-106` (`lastPlayedBefore` loop starting at `index - 1` vs `findLastIndex`) — Verified 456/456 integer-index parity against `BASE` (`172f133a`), including negative and past-end indices; divergence occurs only on manufactured non-integer (`2.5`) or infinite indices that no caller (`src/server/playback-controller.ts`, `web/src/section-state.ts`) can produce.
- `test/section-step.test.ts:162-179` (`withoutFindLastIndex` removal-test and global-prototype-mutation check) — Not a removal test: it executes real `stepTarget` and `countInStep` under a simulated iPadOS 15.0 to 15.3 runtime and asserts returned section indices (mirroring `e2e/timeline.spec.ts:413-423` for `#45` and satisfying `tests-state-a-rule` for a live failure), went red at `BASE` on both calls, and runs synchronously inside `try/finally` with exact descriptor restoration in serial Vitest execution.
- `web/src/PedalSetup.tsx:76` (`[...pedal.monitor].reverse()`) — Verified via Vite SSR probe that rendered HTML is byte-identical with and without `Array.prototype.toReversed`, newest-first order matches `test/pages.test.ts:660`, and `pedal.monitor` is not mutated.
- `eslint.config.js` omitting `Array.fromAsync` — Checked `node_modules/typescript/lib/lib.es2024*.d.ts`: `tsconfig.json`'s `"lib": ["ES2024", "DOM", "DOM.Iterable"]` does not declare `Array.fromAsync`, so `pnpm typecheck` already rejects it.
- `vite.config.ts` default `build.target` (`['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4']`) — Pre-existing and untouched; verified `dist/web/assets/index-DKToDC10.js` parses cleanly under TypeScript `ScriptTarget.ES2021` (0 diagnostics) and contains 0 calls to Safari 15.4+ array/JS APIs or RegExp lookbehinds.
- `src/shared/osc.ts` using Node `Buffer` methods (`alloc`, `readInt32BE`, etc.) — `web/` does not import `src/shared/osc.ts` (`git grep -n "osc\.ts" -- web/` returned 0 hits); it is server/fake-live code only.
- Comments in `eslint.config.js:24-27`, `src/shared/section-step.ts:98-99`, and `test/section-step.test.ts:163` — All load-bearing (explain external Safari 15.4/16 constraints and rejected `findLastIndex` implementation), accurate, and free of em-dashes.

## Minor / nits

- `web/src/PedalSetup.tsx` has no unit test that deletes `Array.prototype.toReversed` the way `test/section-step.test.ts:162-179` deletes `findLastIndex`. Not needed as a gate because `toReversed` was found proactively rather than in a live incident, `test/pages.test.ts:660` covers the newest-first render, and `eslint.config.js` blocks `toReversed`.

## Test quality

Tests added: 1 (`test/section-step.test.ts:174`, covering both `stepTarget` and `countInStep` without `Array.prototype.findLastIndex`) · green against `$BASE` (assert nothing new): 0 (both assertions threw `TypeError: song.sections.findLastIndex is not a function` against `git show 172f133a:src/shared/section-step.ts`) · tautology or removal-test shapes found: 0. Note: the base-oracle check ran via a Node harness against `git show 172f133a:src/shared/section-step.ts` in `mktemp -d` rather than a full `git worktree add` checkout, per the non-Claude review procedure.

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, `pnpm build`, and all 5 directly related Vitest files (257 tests) passed. Run the full `pnpm test` suite before merge per repo merge rules.
- **Commit hygiene:** Both commits (`d2635c6a`, `d966e3f0`) use the GitHub noreply author/committer address, reference `setlist-controller#403`, contain no em-dashes, and pass `pnpm check:private --range origin/main..HEAD`. Working tree was clean at review start; only this review doc is untracked.
- **Likely reviewer asks:** Whether to also restrict `Array.prototype.with` in `eslint.config.js` (Finding 1) so all four ES2023 change-array-by-copy methods from iPadOS 16 are covered together.

## Verdict

**Ready to open a PR with follow-up** (0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW). No merge-blocking defects were found; all acceptance criteria of `setlist-controller#403` hold. Finding 1 (`Array.prototype.with` missing from `eslint.config.js`) is LOW with zero current callers and can either be folded into this branch as a one-line edit or tracked as a follow-up.
