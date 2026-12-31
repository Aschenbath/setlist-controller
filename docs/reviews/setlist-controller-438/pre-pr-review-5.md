# Pre-PR review: setlist-controller#438 Set builder, review 4 re-check (adversarial)

**Branch:** `setlist-controller-438-decided-cuts` vs `origin/main` (merge-base `eab429265d8e2dbbb4168d4712b26c40786263c6`, Merge pull request #436 from nick-vogel/setlist-controller-415-browser-specs)
**Reviewed at:** HEAD `8d87936e3510c9d349c1972dc711c238d7721c67` (setlist-controller#438 pre-PR review 4 closure), clean at start, 16 files total, +765 / -515
**Delta under review:** [Review 4](pre-pr-review-4.md), added by `2c00d2d7632b206e7f2ef598e1125de929a6b60c` (setlist-controller#438 pre-PR review 4). Its only fix is `9b48ccebbc58f81a096b6ede0e9f3da3f49878a8` (setlist-controller#438 pre-PR review 4 finding 1: Leave the set builder's own entry check and the lowest Node version as they were), four files, +15 / -5.
**Reviewed against:** [#438](https://github.com/nick-vogel/setlist-controller/issues/438), review 4 finding 1, AGENTS.md, `testing`, `tests-can-go-red` and `public-repository`
**Date:** 2026-12-30
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## Prior-review closure

One fixed, zero partial, zero untouched. The supplied copy and the committed review agree on the finding. The committed copy adds the closure and decision, and changes the heading punctuation. The closure names the same single fix as the commit search. The current issue explicitly keeps the original Node minimum and entry check, superseding the earlier proposal for a separate executable.

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Scope | Checked the checkout, issue, commit objects, fix diff and merge-base. Compared the source and both installation guides with main. | All three match main. The engine requirement is back to `>=24`. Only the separate removal of `test:e2e:fast` differs in the package file. |
| A. Reported failure | Ran `sh docs/reviews/setlist-controller-438/repro/set-builder-24.2.sh` in a temporary export of the fix parent and at HEAD. | Held. The parent returned 0 twice, printed zero bytes and wrote neither file. HEAD wrote the set and manifest, printed 336 bytes, returned 0 for the build and 2 with usage for the bad flag. |
| B. Working version | Ran `sh docs/reviews/setlist-controller-438/repro/set-builder.sh` on both revisions with Node v24.3.0. | Held. Both runs produced both files, a 336-byte summary and exits 0 and 2. |
| C. Restored minimum | Repeated A with only the runtime version changed to v24.0.0 in a temporary script. All three runtime downloads passed their checksum checks on macOS arm64. | Held. The parent reproduced the silent failure. HEAD gave the same successful results as A. |
| D. Import and direct launch | On v26.3.0, imported the entry module from an inline module and ran `node src/set-builder/main.ts --bogus` on both revisions. | Held. Imports exited 0 with empty stdout and stderr. Both direct launches printed usage and exited 2. |
| Existing regression coverage | Ran `pnpm test` and `pnpm test:skill` at HEAD, including the command smoke test and relative-path checks. The fix added no new tests. | 3,581 passed and 6 skipped in the default suite. All 305 skill tests passed. |
| Static checks | Ran `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD` and `git diff --check 2c00d2d7..HEAD`. | Passed. A separate branch-wide whitespace check flagged the two-space Markdown line breaks in review 3, lines 3 to 6. Those lines predate this fix. |

**Overall:** The restored entry check runs the command on the original minimum and on the version that exposed the failure. The working version still builds a set, and importing the module remains silent.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: A. The original v24.2.0 proof failed on the parent and passed at HEAD.
- held: B. The v24.3.0 control passed on both revisions.
- held: C. The restored v24.0.0 minimum produced the set, manifest, summary and correct exit codes at HEAD.
- held: D. Imports remained silent and direct launches rejected invalid arguments on both revisions.

## Verdict

No proven break. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW. Review 4 finding 1 is closed. No regression was reproduced in the fix.
