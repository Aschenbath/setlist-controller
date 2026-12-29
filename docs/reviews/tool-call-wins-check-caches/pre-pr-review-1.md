# Pre-PR review: tool-call-wins-check-caches Keep the type check and lint caches (adversarial)

**Branch:** `tool-call-wins-check-caches` vs `origin/main` (merge-base `81441b4a9840bae516e01ac4fbc556834da39663`, Merge pull request #431 from nick-vogel/tool-call-wins-wait-limit)
**Reviewed at:** HEAD `b4625a65b7c5ce198061363512758f0bd5e6efa6` (Keep the type check and lint caches in dist, so a repeat run only checks what changed), working tree clean, 3 files total (`docs/reviews/tool-call-wins-check-caches/brief.md`, `package.json`, `tsconfig.json`), +29 / -1
**Reviewed against:** `docs/reviews/tool-call-wins-check-caches/brief.md`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, global rules `whole-surface-of-a-change` and `comments-must-be-load-bearing`
**Date:** 2026-12-29
**Reviewer:** Gemini Neon (high), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Typecheck on branch HEAD | `pnpm typecheck` | Pass |
| Lint on branch HEAD | `pnpm lint` | Pass |
| Stage config check on branch HEAD | `pnpm check:config` | Pass |
| Public-repo private terms and IP check | `pnpm check:private --range origin/main..HEAD` | Pass |
| Production build on branch HEAD | `pnpm build` | Pass (`dist/.eslintcache` and `dist/tsconfig.tsbuildinfo` intact) |
| Full default test suite on branch HEAD | `pnpm test` (followed by idle re-run of `pnpm exec vitest run test/cue-clip-names.test.ts` after 2 load-flake failures while 3 parallel attack scripts ran) | Pass (154/155 files passed during parallel load; `test/cue-clip-names.test.ts` passed 16/16 in 1.09 s on idle CPU; 6 pre-existing skipped) |
| Attack 1: Cold vs warm speed, missing `dist/`, and parity with `$BASE` (`package.json`, `tsconfig.json`) | Isolated `git archive HEAD` clone with no `dist/`; timed cold vs warm `pnpm lint` and `pnpm typecheck` and compared against `$BASE` (`eslint .`, `tsc --incremental false`) | Held (cold `pnpm lint` creates `dist/.eslintcache` in 10.97 s user / 44.60 s real; warm drops to 1.16 s user / 6.75 s real; cold `pnpm typecheck` creates `dist/tsconfig.tsbuildinfo` in 8.76 s user / 29.56 s real; warm drops to 2.90 s user / 10.51 s real; parity with `$BASE` exit 0 and empty output) |
| Attack 2: Error persistence across repeat runs and recovery after fix (`package.json`, `tsconfig.json`) | Isolated clone introducing a lint error (`web/src/main.tsx` `.at(0)`), a plain lint warning (`web/src/__probe_warn.tsx` `react-hooks/exhaustive-deps`), a direct type error (`src/server/flags.ts`), and a cross-file type error (renaming exported `readFlags` in `src/server/flags.ts`); ran twice unchanged, then reverted | Held (lint error exits 1 with identical output on runs 1 and 2, passes after fix; plain warning reports 1 warning on runs 1 and 2 and exits 1 under `--max-warnings 0`; direct and cross-file type errors report identical diagnostics on runs 1 and 2 and pass after fix; `tsc` exits 2 on run 1 and 1 on repeat runs, both non-zero) |
| Attack 3: `eslint.config.js` rule changes re-checking unchanged cached files (`package.json`) | Warmed cache in isolated clone, then edited only `eslint.config.js` across three rule blocks (`no-console` in base block, `map` in `no-restricted-properties`, `JSON` selector in `src/contract/` `no-restricted-syntax`), then reverted | Held (all three edits invalidated cached entries and reported 151 errors, 64 errors, and `src/contract/` `Test syntax ban JSON` errors on unchanged files; reverting returned to exit 0) |
| Attack 4: Missing and damaged cache files on clean and failing trees (`package.json`, `tsconfig.json`) | Replaced `dist/.eslintcache` and `dist/tsconfig.tsbuildinfo` with empty, 25%/50%/90% truncated, non-JSON garbage, `null`, `{}`, `[]`, `123`, `"hello"`, bad flatted index/entry, and older TypeScript formats (`version: "0.0.0"`, `"5.9.0"` with object `fileInfos`), both clean and with active lint/type errors | Held (every realistic damage mode recovered cleanly, rebuilt the cache, and reported active lint/type errors; only a hand-manufactured `tsbuildinfo` matching exact current `version: "6.0.3"` with non-array `fileInfos` crashed `tsc`) |
| Attack 5: Concurrency on cold cache creation (`package.json`, `tsconfig.json`) | Spawned 4 parallel cold `pnpm lint`, 4 parallel cold `pnpm typecheck`, and parallel cold `pnpm lint` + `pnpm typecheck` with no `dist/` directory | Held (all parallel runs exited 0 with valid `dist/.eslintcache` and `dist/tsconfig.tsbuildinfo` written) |
| Attack 6: Same-size same-mtime edits, `tsconfig.json` option edits, added files, and deleted files (`package.json`, `tsconfig.json`) | Warmed caches, then injected a lint+type error into `src/server/flags.ts` preserving exact byte size and `mtime` (`utimesSync`), dropped `DOM` from `tsconfig.json` `lib`, added a failing file, deleted an imported file (`src/contract/compare.ts`), and deleted a failing lint file | Held (both `pnpm lint` and `pnpm typecheck` detected the same-size same-mtime edit; `tsconfig.json` change triggered 234 lines of errors; new/deleted files caught and cleared cleanly) |
| Attack 7: CI `static` sequence, `pnpm build` cache preservation, and compatible CLI flags (`package.json`, `tsconfig.json`) | Ran `rm -rf dist && pnpm lint && pnpm typecheck && pnpm check:config && pnpm build`, compared cache `stat` (inode/mtime/size) across `pnpm build`, and tested `pnpm lint --fix`, `pnpm lint src/server/flags.ts`, `pnpm typecheck --noEmit`, and `pnpm typecheck --incremental false` | Held (cache files kept identical inode, mtime, and size across `pnpm build`; all four CLI variants exited 0 and `--fix` persisted the fix cleanly) |
| Attack 8: Ambient `.d.ts` edit and 2-hop type re-export propagation (`tsconfig.json`) | Warmed `tsbuildinfo`, edited `web/src/vite-env.d.ts` without touching its consumer, and edited file A in an `A -> B -> C` type re-export chain | Held (`pnpm typecheck` caught both the ambient `.d.ts` break and the 2-hop break on run 1 and repeat run 2) |
| Attack 9: `pnpm lint --quiet` interaction with `dist/.eslintcache` on warning-level rules (`package.json`) | Ran `pnpm lint --quiet` followed by plain `pnpm lint` and `pnpm lint --max-warnings 0` on a file triggering `react-hooks/exhaustive-deps` (`warn`) in `web/src/`; preserved in `repro/lint-quiet-poisons-cache.mjs` | **Broke (LOW)** (`pnpm lint --quiet` wrote 0 warnings into `dist/.eslintcache`; subsequent plain `pnpm lint` reported 0 warnings and `pnpm lint --max-warnings 0` exited 0) |
| Attack 10: `pnpm lint --no-cache` CLI override (`package.json`) | Ran `pnpm lint --no-cache` against HEAD vs `$BASE` (`eslint . --no-cache`); preserved in `repro/lint-no-cache-fails.mjs` | **Broke (LOW)** (exited 2 with `The option 'cache-strategy' did not have its dependencies met.`, vs exit 0 at `$BASE`) |
| Static clearance 1: Diff scope, CI workflow untouched, `.gitignore`, and `dist/` deletion callers | `git diff --name-only "$BASE"`, `.gitignore`, `vite.config.ts`, `git grep` across `scripts/`, `test/`, `e2e/`, `src/` | Cleared |
| Static clearance 2: Public-repository rules and comment hygiene on touched lines | `pnpm check:private --range origin/main..HEAD` and line-by-line review of all 3 changed files | Cleared |

**Overall:** Every promise in `docs/reviews/tool-call-wins-check-caches/brief.md` for normal `pnpm lint`, `pnpm typecheck`, `pnpm build`, CI, rule edits, error persistence, and damaged-cache recovery held under execution. Two LOW breaks were proved on `package.json:14` when extra ESLint CLI flags are appended to `pnpm lint`: `pnpm lint --quiet` poisons `dist/.eslintcache` so subsequent plain `pnpm lint` and `pnpm lint --max-warnings 0` silently drop warning-level rules (such as `react-hooks/exhaustive-deps` in `web/`), and `pnpm lint --no-cache` exits 2 because `--cache-strategy content` depends on `--cache`. Neither break affects CI, default `pnpm lint`, or error-level lint rules, so both are follow-ups rather than merge blockers.

## Confirmed Issues

### 1. `pnpm lint --quiet` poisons `dist/.eslintcache` and hides warnings on later `pnpm lint` runs — LOW
- **Location:** `package.json:14`
- **Attribution:** Introduced — `git show 81441b4a9840bae516e01ac4fbc556834da39663:package.json | grep -n '"lint"'` shows `14: "lint": "eslint .",` with no `--cache`; `git log --oneline --reverse -S'cache-location dist/.eslintcache' 81441b4a..HEAD` points to `b4625a65` (Keep the type check and lint caches in dist, so a repeat run only checks what changed).
- **Real-world trigger:** A developer working on `web/` (where `eslint.config.js:20` enables `reactHooks.configs.flat.recommended`, setting `react-hooks/exhaustive-deps`, `react-hooks/incompatible-library`, and `react-hooks/unsupported-syntax` to `'warn'`) runs `pnpm lint --quiet` to focus on errors, then runs plain `pnpm lint` or `pnpm lint --max-warnings 0` without editing a file that has a warning. Capped at LOW because nothing in the repo, CI (`.github/workflows/ci.yml:72`), or docs invokes `--quiet` or `--max-warnings`, and error-level rules (`severity === 2`) are unaffected. Upgrade to MEDIUM if any script, hook, or workflow adds `pnpm lint --quiet` or `pnpm lint --max-warnings 0` (check via `git grep -n -E 'lint --quiet|max-warnings'`).

**Evidence** — `package.json:14`:
```json
    "lint": "eslint . --cache --cache-strategy content --cache-location dist/.eslintcache",
```
In ESLint `v10.12.0`, `node_modules/eslint/lib/shared/translate-cli-options.js:192-194` sets `ruleFilter = quiet && maxWarnings === -1 ? quietRuleFilter : () => true` so warning rules do not run under `--quiet`, while `node_modules/eslint/lib/cli-engine/lint-result-cache.js:48-57` computes `hashOfConfigFor(config)` from `${pkg.version}_${nodeVersion}_${stringify(config)}` without `ruleFilter`.

**Failure mode** — A React component in `web/src/` triggers `react-hooks/exhaustive-deps` (a real warning rule in `eslint.config.js`). Running `pnpm lint --quiet` exits 0 and writes a 0-warning entry into `dist/.eslintcache` under the same config hash as plain `pnpm lint`. Subsequent `pnpm lint` reports 0 warnings (instead of 1 warning) and `pnpm lint --max-warnings 0` exits 0 (instead of 1) until the file is edited or `dist/.eslintcache` is removed. (Error-level rules remain reported on subsequent runs: verified with a file containing both `.at(0)` and a missing `useEffect` dependency.)

**Recommended fix** — Route `package.json:14` through a small wrapper script `scripts/lint.mjs` (shared with Issue 2) that omits the cache flags whenever `--no-cache` or `--quiet` appears before `--`:
```diff
--- a/package.json
+++ b/package.json
@@ -11,7 +11,7 @@
     "dev:fake-live": "node src/fake-live/main.ts",
     "dev:server": "node src/server/main.ts --connections-config \"$HOME/Library/Application Support/setlist-controller/connections-dev.json\" --lateness-log dist/dev-cue-lateness.log",
     "dev:web": "vite",
-    "lint": "eslint . --cache --cache-strategy content --cache-location dist/.eslintcache",
+    "lint": "node scripts/lint.mjs",
     "check:private": "node scripts/check-private-terms.mjs",
     "check:config": "node src/check-config/main.ts",
     "typecheck": "tsc",
```
```js
// scripts/lint.mjs
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const eslintBin = resolve(import.meta.dirname, '../node_modules/eslint/bin/eslint.js');
const forwarded = process.argv.slice(2);
const separator = forwarded.indexOf('--');
const optionArgs = separator === -1 ? forwarded : forwarded.slice(0, separator);
const disableCache = optionArgs.some((arg) => arg === '--no-cache' || arg === '--quiet');
const cacheArgs = disableCache
  ? []
  : ['--cache', '--cache-strategy', 'content', '--cache-location', 'dist/.eslintcache'];

const result = spawnSync(process.execPath, [eslintBin, '.', ...cacheArgs, ...forwarded], {
  stdio: 'inherit',
});
if (result.error) {
  console.error(result.error.message);
  process.exit(2);
}
if (result.signal) {
  process.kill(process.pid, result.signal);
}
process.exit(result.status ?? 1);
```

**Remediation brief**
- **Design intent:** `pnpm lint` caches results in `dist/.eslintcache` using content hashing (`--cache-strategy content`) so repeat runs on unchanged files skip re-linting, while never allowing a warning-filtered run (`--quiet`) to populate the shared cache and hide warnings from later unfiltered runs. If `spawnSync` itself cannot launch Node or receives a termination signal, the wrapper surfaces the error (exit 2) or re-raises the signal rather than masking a failure.
- **Full surface:** `package.json:14` and new file `scripts/lint.mjs` (solves both Issue 1 and Issue 2 together). `git grep -n '"lint"\|pnpm lint'` confirmed no other file parses the `"lint"` script string; `.github/workflows/ci.yml:72` and `docs/merge-rules.md:11` invoke `pnpm lint` with no arguments.
- **Must preserve:** Cold and warm `pnpm lint` behaviour and speedup using `dist/.eslintcache` with `--cache-strategy content`; error persistence across repeat runs; invalidation on `eslint.config.js` edits; recovery from missing or damaged `dist/.eslintcache`; forwarding arbitrary extra ESLint flags (such as `--fix`, `--max-warnings`, `--cache-location`, or explicit file paths) after the default cache flags so caller flags take precedence; `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm check:private`, `pnpm build`, and `pnpm test`.
- **Do not touch:** `tsconfig.json` and `eslint.config.js` (all TypeScript incremental checks and `eslint.config.js` invalidation attacks held; see Reviewed and Dismissed).
- **Proof:** `node docs/reviews/tool-call-wins-check-caches/repro/lint-quiet-poisons-cache.mjs` (exits 1 now, must exit 0 after fix).

### 2. `pnpm lint --no-cache` exits 2 because `--cache-strategy content` depends on `--cache` — LOW
- **Location:** `package.json:14`
- **Attribution:** Introduced — `git show 81441b4a9840bae516e01ac4fbc556834da39663:package.json | grep -n '"lint"'` shows `14: "lint": "eslint .",` where `pnpm lint --no-cache` exited 0; `git log --oneline --reverse -S'cache-location dist/.eslintcache' 81441b4a..HEAD` points to `b4625a65` (Keep the type check and lint caches in dist, so a repeat run only checks what changed).
- **Real-world trigger:** A developer trying to force a one-off uncached lint run runs `pnpm lint --no-cache` (symmetric with `pnpm typecheck --incremental false`, which exits 0). Rated LOW because ESLint fails loudly with exit code 2 (no silent wrong answer), nothing in the repo or CI passes `--no-cache`, and `pnpm exec eslint .` or deleting `dist/.eslintcache` works around it immediately.

**Evidence** — `package.json:14`:
```json
    "lint": "eslint . --cache --cache-strategy content --cache-location dist/.eslintcache",
```
In ESLint `v10.12.0`, `node_modules/eslint/lib/options.js:288-289` declares `option: "cache-strategy"` with `dependsOn: ["cache"]`.

**Failure mode** — Running `pnpm lint --no-cache` executes `eslint . --cache --cache-strategy content --cache-location dist/.eslintcache --no-cache`. Optionator resolves `cache: false` alongside `cacheStrategy: "content"` and exits with code 2 and `The option 'cache-strategy' did not have its dependencies met.`, whereas `$BASE` exited 0.

**Recommended fix** — Use the shared `scripts/lint.mjs` wrapper in Issue 1, which omits `--cache`, `--cache-strategy`, and `--cache-location` when `--no-cache` is passed before `--` so `eslint . --no-cache` runs cleanly and exits 0.

**Remediation brief**
- **Design intent:** Passing `--no-cache` to `pnpm lint` disables caching for that run without triggering ESLint's `cache-strategy` dependency check, matching `pnpm typecheck --incremental false` and `$BASE`'s `pnpm lint --no-cache`.
- **Full surface:** `package.json:14` and `scripts/lint.mjs` (shared with Issue 1).
- **Must preserve:** Default `pnpm lint` still runs with `--cache --cache-strategy content --cache-location dist/.eslintcache`; all other ESLint CLI flags continue to forward unchanged; `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm check:private`, `pnpm build`, and `pnpm test`.
- **Do not touch:** `tsconfig.json` (`pnpm typecheck --incremental false` already exits 0; see Reviewed and Dismissed Attack 7).
- **Proof:** `node docs/reviews/tool-call-wins-check-caches/repro/lint-no-cache-fails.mjs` (exits 1 now with ESLint exit 2, must exit 0 after fix).

## Reviewed and Dismissed

- held: Attack 1 (`package.json` and `tsconfig.json`, cold vs warm speed, missing `dist/`, and `$BASE` parity): on a fresh clone with no `dist/`, cold `pnpm lint` created `dist/.eslintcache` in 10.97 s user (44.60 s real) and repeat warm runs dropped to 1.16 s user (6.75 s real); cold `pnpm typecheck` created `dist/tsconfig.tsbuildinfo` in 8.76 s user (29.56 s real) and repeat warm runs dropped to 2.90 s user (10.51 s real); both matched `$BASE`'s `eslint .` and `tsc --incremental false` output and exit code 0.
- held: Attack 2 (`package.json` and `tsconfig.json`, error persistence on repeat runs and recovery after fix): introducing a lint error in `web/src/main.tsx` exited 1 with byte-identical output on runs 1 and 2 and exited 0 after revert; plain `pnpm lint` on a `react-hooks/exhaustive-deps` warning reported 1 warning on runs 1 and 2 and exited 1 under `--max-warnings 0`; introducing a direct error in `src/server/flags.ts` and a cross-file error (renaming exported `readFlags`) produced identical TypeScript diagnostics on runs 1 and 2 and exited 0 after revert (`tsc` exits 2 on the first failing run and 1 on repeat failing runs, both non-zero failures, and `git grep typecheck` confirmed zero callers check for exact exit code 2).
- held: Attack 3 (`package.json`, `eslint.config.js` rule change invalidation): editing only `eslint.config.js` after warming `dist/.eslintcache` re-checked unchanged files across the base block (`no-console`: 151 errors), the `web/`+`src/shared/` block (`no-restricted-properties` `map`: 64 errors), and the `src/contract/` block (`no-restricted-syntax` `JSON`: 3+ errors), and reverting returned cleanly to exit 0.
- held: Attack 4 (`package.json` and `tsconfig.json`, missing and damaged cache files): replacing `dist/.eslintcache` and `dist/tsconfig.tsbuildinfo` with empty files, 25%/50%/90% truncated copies, non-JSON bytes, `null`, `{}`, `[]`, `123`, `"hello"`, invalid flatted references/values, and older TypeScript formats (`version: "0.0.0"` and `"5.9.0"` with object `fileInfos`) recovered cleanly and still reported active lint and type errors; only a hand-manufactured `tsbuildinfo` matching exact current `version: "6.0.3"` with a non-array `fileInfos` crashed `tsc` (`TypeError: buildInfo.fileInfos.forEach is not a function`), which no writer or crash path produces.
- held: Attack 5 (`package.json` and `tsconfig.json`, concurrent cold runs): 4 parallel cold `pnpm lint` runs, 4 parallel cold `pnpm typecheck` runs, and parallel cold `pnpm lint` + `pnpm typecheck` with no `dist/` directory all exited 0 and left valid cache files on disk.
- held: Attack 6 (`package.json` and `tsconfig.json`, same-size same-mtime edit, `tsconfig.json` change, added and deleted files): editing `src/server/flags.ts` to inject `var _x:number="a";` while keeping exact byte size and `mtime` was caught by both `pnpm lint` (exit 1) and `pnpm typecheck` (exit 2); removing `"DOM"` from `tsconfig.json` `lib` invalidated `tsbuildinfo` and failed with 234 lines of errors; new failing files, deleted imported files (`src/contract/compare.ts`), and deleted failing lint files were all handled accurately.
- held: Attack 7 (`package.json` and `tsconfig.json`, CI `static` sequence, `pnpm build` preservation, and extra CLI flags): running `rm -rf dist && pnpm lint && pnpm typecheck && pnpm check:config && pnpm build` succeeded and kept identical inode, mtime, and byte size on both `dist/.eslintcache` and `dist/tsconfig.tsbuildinfo` across `pnpm build`; `pnpm lint --fix`, `pnpm lint src/server/flags.ts`, `pnpm typecheck --noEmit`, and `pnpm typecheck --incremental false` all exited 0 and behaved as expected.
- held: Attack 8 (`tsconfig.json`, ambient `.d.ts` edit and 2-hop type propagation): editing `web/src/vite-env.d.ts` without touching its consumer failed `pnpm typecheck` with `TS2322`, and editing file A in an `A -> B -> C` re-export chain failed `pnpm typecheck` with `TS2322` on both run 1 and repeat run 2.
- cleared: Static clearance 1 (`docs/reviews/tool-call-wins-check-caches/brief.md` scope, CI immutability, `.gitignore`, and `dist/` deletion callers): `git diff --name-only 81441b4a` lists only `docs/reviews/tool-call-wins-check-caches/brief.md`, `package.json`, and `tsconfig.json` (`.github/workflows/ci.yml` untouched); `.gitignore:2` ignores `dist/`; `vite.config.ts:12-13` empties only `../dist/web`; and `git grep -n -E 'rm(Sync)?\([^)]*dist|unlink.*dist'` found zero callers that delete `dist/` as a whole.
- cleared: Static clearance 2 (`.claude/rules/public-repository.md` and `comments-must-be-load-bearing`): `pnpm check:private --range origin/main..HEAD` passed, the diff adds no code comments, and no private organization, non-maintainer name, or disallowed network detail appears in the changed files.

## Verdict

2 proven breaks: 0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW (0 merge blockers, 2 follow-ups). Ready to merge with follow-ups.
