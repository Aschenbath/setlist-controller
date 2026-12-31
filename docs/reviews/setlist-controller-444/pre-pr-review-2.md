# Pre-PR review: setlist-controller#444 Recheck the install guide correction

**Branch:** `setlist-controller-444-old-installs` vs `origin/main` (merge-base `f6851e38cda6f35120a0f30918e5a30dc16498db`, Merge pull request #439 from nick-vogel/setlist-controller-438-decided-cuts)

**Reviewed at:** HEAD `662e171985dd93ee1fd4901256fd61885650d027` (setlist-controller#444 pre-PR review 1 closure), 0 uncommitted files, 0 untracked files, 6 files total, +99 / -77.

**Delta under review:** One fix after `c4daeb3027087fb0f466573acb7576a9afc9a3d7` (setlist-controller#444 pre-PR review 1). The sole matching commit was `d987681d922722907b90042d372b6c28ee7bc2d5` (setlist-controller#444 pre-PR review 1 finding 1: Section 7 of the install guide still said the script renames connections.json). It changed one line in `docs/install.md`, +1 / -1.

**Reviewed against:** [#444](https://github.com/nick-vogel/setlist-controller/issues/444), criterion 3, and finding 1 of the supplied `444-pre-pr-review-1.md`. The [committed review](pre-pr-review-1.md) has the same finding and adds the closure table. Its fix list matches the commit history.

**Date:** 2026-12-30

**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Original proof | Searched the fix parent's guide in a temporary directory, then ran `git grep -n -o -F 'connections.json' -- docs/install.md` at HEAD. | One match at line 327 before the fix. No matches after it, exit 1. |
| Regression check | Removed the exact obsolete sentence and one following space from the parent text in memory. Compared the entire result with HEAD and the working file. Read sections 4 and 7 together. | Both comparisons were identical. The two config choices, replacement of local edits, startup commands, path override and log instructions remain intact. |
| Default suite | `pnpm test`, including the tracked-file conflict marker check | 3,581 passed and 6 skipped across 155 files. |
| Script suite | `pnpm test:scripts` | 74 passed across 2 files. |
| Static checks | `git diff --check d987681d^ d987681d`, `pnpm lint` and `pnpm typecheck` | All passed. |

**Overall:** Section 7 now agrees with section 4 on where the installed files come from. The correction closes the only finding and leaves the rest of the guide intact.

## Approach decisions

- Keep section 4's approach. Omit the retired migration and retain the instructions for the current Production and Dev files.

## Prior-review closure

Finding 1 (MEDIUM) is fully fixed. One closed, zero partially fixed and zero untouched. The defect was in the instructions, so the documentation change resolves it completely.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- Loss of current setup instructions. The comparison with the parent shows that only the former rename claim was removed. The Dev command now leads directly into the path override.

## Minor / nits

None.

## Test quality

The fix changed no tests. The repository's `testing` rule excludes assertions about exact prose. The original one-time check and the full guide comparison covered the edit.

## Before opening the PR

- **CI readiness:** All checks run for this recheck passed.
- **Commit hygiene:** The fix is confined to the guide. This review is uncommitted.
- **Likely reviewer ask:** Sections 4 and 7 both describe copying the current files from the repository.

## Verdict

Ready to open a PR. The recheck found no regressions or outstanding findings.
