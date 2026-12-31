# Pre-PR review: setlist-controller#444 Retire the old launcher cleanup

**Branch:** `setlist-controller-444-old-installs` vs `origin/main` (merge-base `f6851e38cda6f35120a0f30918e5a30dc16498db`, Merge pull request #439 from nick-vogel/setlist-controller-438-decided-cuts)  
**Reviewed at:** HEAD `e13bd7e5b9a0c234ef380c36c662a6d2040e9463` (setlist-controller#444 Drop the launcher's clean-up of installs from before 29 November), 0 uncommitted files, 0 untracked files, 5 files total, +9 / -76  
**Reviewed against:** [#444](https://github.com/nick-vogel/setlist-controller/issues/444), all four acceptance criteria, `AGENTS.md`, `testing`, `public-repository`, `whole-surface-of-a-change`, `tests-can-go-red` and `tests-state-a-rule`. Fresh review, no separate plan or previous review for this ticket.  
**Date:** 2026-12-30  
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Scope and syntax | Compared all five files with the merge-base, ran `git diff --check f6851e38` and `bash -n` on each changed script | Clean |
| Retired paths | Searched the shell scripts for the old names, variables, unsuffixed job path and LaunchAgents. Traced the config and secrets helpers that also source the common script. | No old path or dangling variable use. Both current job paths remain under Application Support. |
| Install guide | Searched the whole guide for the old names and migration instructions, then compared sections 4 and 7 with the installer at both revisions | Section 7 still promises the rename. Finding 1. |
| macOS scripts | `pnpm test:scripts` | 74 passed in 2 files. The launcher tests use a temporary home and fake launchctl. No live job was changed. |
| Default suite | `pnpm test` | 3,581 passed, 6 skipped in 155 files |
| Other suites | `pnpm test:contract` and `pnpm test:skill` | 29 and 305 passed respectively |
| Static checks and build | `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, `pnpm build` with output directed to a temporary folder | All passed |
| Test audit | Read both changed cases and the two deleted cases. In a temporary copy, overwrote the installed pedal file with invalid content just after the copy. | The install assertion failed at line 128 on the wrong bytes. Both changed cases passed with the original helper. |
| Base test run | Read base files with `git show` | A full base checkout is outside the Codex review procedure, so the suite was not run there. |

**Overall:** The scripts drop the three obsolete paths and retain the current install and uninstall behaviour. Section 7 still describes a migration that section 4 and the installer have dropped. Delete that sentence before opening the PR.

## Approach decisions

- Follow section 4's treatment of retired setup instructions. Remove the obsolete sentence from section 7 and leave the current config instructions in place.

## Confirmed Issues

### 1. Section 7 still tells operators the installer renames the old connections file (MEDIUM)

- **Location:** `docs/install.md:327`, section 7.
- **Attribution:** Introduced. The sentence already appears at line 329 of the base guide. At that revision `scripts/install-launcher.sh:92` ran `mv "$OLD_CONNECTIONS" "$DEV_CONNECTIONS"`. Running `git log --oneline --reverse -S'mv "$OLD_CONNECTIONS" "$DEV_CONNECTIONS"' f6851e38..HEAD` identifies the sole branch commit above as the one removing the behaviour. The same search for `An install from before the two files` in the guide returns no commit.
- **Real-world trigger:** An operator following section 7 to determine which file supplies Dev targets reads a promise to carry an older file forward. The playback Mac has no legacy file according to #444. The impact is incorrect operating instructions and an unmet acceptance criterion, with no observed loss of settings.

**Evidence**

> An install from before the two files had one `connections.json`, and the install script renames it to `connections-dev.json` (section 4).

**Failure mode**

The cited section no longer describes that operation. At `scripts/install-launcher.sh:79-82` the installer stops the job and calls the config installer. At `scripts/install-config.sh:13,29-31` that helper copies the three current files from the repository. No step renames the old file. The search below found exactly one obsolete reference in the guide.

**Recommended fix**

Delete the quoted sentence, including its section 4 reference, between the description of the Dev command and the instructions for choosing another path.

**Remediation brief**

- **Design intent:** The repository supplies the Production, Dev and pedal files. Section 4 covers installation and section 7 tells operators which file the server reads. Both sections must describe the current two choices.
- **Full surface:** Only `docs/install.md:327` needs editing. Section 4 at `docs/install.md:99-101,127-129` already reflects the scripts. The guide search found no other migration claim.
- **Must preserve:** Keep the descriptions of both files, replacement of hand edits, `pnpm start`, `pnpm dev:server`, the explicit `--connections-config` override and the startup log. Keep the script behaviour covered by `test/install-launcher-scripts.test.ts:111-142,377-399`.
- **Do not touch:** Do not restore the legacy branch or remove the current LaunchAgents check. See the dismissals below.
- **Proof:** Run `git grep -n -o -F 'connections.json' -- docs/install.md` from the repository root. It prints `docs/install.md:327:connections.json` now. After the edit it should print nothing and exit 1. Read the paragraph once to check the two adjoining sentences. This is a one-time check, in keeping with the repository's rule against testing prose.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **Loss of server shutdown or login isolation.** The shared stop function still uses the same service label. The install case observes removal of the loaded marker, both job files, no files in LaunchAgents and reuse of the same release on reinstall.
- **Uninstall leaves config and logs.** Section 4 explicitly promises to retain them. The uninstall case verifies the installed jobs, app and releases are removed, the log and edited Production file survive, and a second uninstall succeeds.
- **Loss of migration coverage.** The two deleted cases exercised the retired rename and conflict refusal. The revised install case still checks the installed Dev file and also compares the Production and pedal files with their sources.

## Minor / nits

None.

## Test quality

Zero new tests, two modified, two removed. No tautologies or removal-only cases found. Both changed cases check real filesystem changes. The config corruption check above exercised the new assertion independently of the expected input. The base comparison was by inspection only.

## Before opening the PR

- **CI readiness:** All local checks listed above passed.
- **Commit hygiene:** Keep the correction to the one sentence. The review is uncommitted.
- **Likely reviewer ask:** Confirm both guide sections describe the same config flow.

## Verdict

Not ready to open a PR. Finding 1 blocks the third acceptance criterion of #444. No other findings or follow-ups.

## Remediation — 2026-12-30

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (MEDIUM) | `d987681d` drop the sentence on the rename | red→green: `git grep -n -o -F 'connections.json' -- docs/install.md` gives one line before and none after | 0 | proved by execution |
