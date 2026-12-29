# Keep the type check and lint caches

Nick picked this win on 2026-12-29. No issue: this file is the brief.

## What should change, and why

`pnpm typecheck` and `pnpm lint` read every file again on each run. Both tools can keep what they worked out last time, so
a run with few changes takes less time.

## How we know it works

- [ ] Given no change since the last run, when either command runs again, then it is faster and gives the same answer.
- [ ] When a file has an error, both the first and a repeat run report it and exit with a failure.
- [ ] When an error is fixed, the next run passes.
- [ ] When a rule in `eslint.config.js` changes, files that did not change are checked again.
- [ ] When a cache file is missing or damaged, the command still gives the right answer.
- [ ] Existing commands, their names and what they check stay as they are.

## What must stay true

- The caches stay under `dist/`, which git ignores, and `pnpm build` does not delete them.
- No change to the CI workflow. CI starts with no cache and gives the same result.

## Risk

Low. A wrong cached answer is the thing to look for.
