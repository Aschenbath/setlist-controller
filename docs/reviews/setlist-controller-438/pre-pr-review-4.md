# Pre-PR review: setlist-controller#438 Decided cuts, review 3 re-check (adversarial)

**Branch:** `setlist-controller-438-decided-cuts` vs `origin/main` (merge-base `eab429265d8e2dbbb4168d4712b26c40786263c6`, Merge pull request #436 from nick-vogel/setlist-controller-415-browser-specs)
**Reviewed at:** HEAD `42acd34962259ed9de13042141d22d10602eaf53` (setlist-controller#438 pre-PR review 3 closure), clean at start, 17 files total, +639 / -530
**Delta under review:** [Review 3](pre-pr-review-3.md), added by `0364d2b659850eded4a8da9a1c66f467c1e2c625` (setlist-controller#438 pre-PR review 3). The two fix commits below match the closure table. Together they changed five files, +42 / -19.
**Reviewed against:** [#438](https://github.com/nick-vogel/setlist-controller/issues/438), review 3 findings 1 to 3, AGENTS.md, `testing`, `tests-can-go-red` and `public-repository`. The supplied review copy lacks the appended closure and differs in heading punctuation.
**Date:** 2026-12-30
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

| Fix commit | Subject | Files |
| --- | --- | --- |
| `b94265a84a1ffe986b60be672348fd754d6ee5a0` | setlist-controller#438 pre-PR review 3 finding 1: Need Node 24.3, the first where import.meta.main is true in a TypeScript entry | README.md, docs/install.md, package.json and repro/set-builder.sh |
| `c4e25f6e653744f7d0c211faddabc709e054e028` | setlist-controller#438 pre-PR review 3 findings 2 and 3: Check the default run's first cue and its silent wait, and the 1 s before the follow target | test/eos-recording-scripts.test.ts |

## Prior-review closure

Two fixed, one partial and two untouched. Finding 1 is open. The revised minimum works, but #438 still specifies Node 24.2 and the original failure still occurs there. Findings 2 and 3 are fixed. Findings 4 and 5 were deferred in review 3 and were outside this re-check.

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Scope | Checked origin, instructions, review source, issue, fix subjects, both diffs and commit objects. | Correct checkout. No other fix commit. |
| A. Original minimum | Ran the original proof from the parent of the first fix on HEAD. Repeated with file diagnostics on the merge-base, that parent and HEAD. Used checksum-verified Node v24.2.0 on macOS arm64. | Broke, finding 1. Only the merge-base wrote the set and manifest, printed a 336-byte summary and returned 2 for the bad flag. |
| B. Revised minimum | Ran `sh docs/reviews/setlist-controller-438/repro/set-builder.sh` against the first fix's parent and HEAD on v24.3.0. | Held on both. Two files, 336 summary bytes, build exit 0 and usage exit 2. |
| C. Opening park | Ran `repro/recorder.sh park` and repeated with the second fix's parent in place of the merge-base. | Held. Cue 7 passed all 52 parent cases. The new default test rejected it, as did the merge-base. |
| D. Manual wait | Repeated C with `manual`, sending Go while waiting. | Held. All 52 parent cases missed it. The new final wire check failed. The merge-base also rejected it. |
| E. Follow timing | Repeated C with `follow`, doubling the delay. | Held. All 52 parent cases missed it. HEAD measured 2.5 seconds and failed the 1.5 second bound. The merge-base also rejected it. |
| Recorder regression | Ran the unmodified recorder against the parent tests in a temporary folder and ran `pnpm test:scripts` at HEAD. | 52 recorder cases passed before, 54 after. All 76 script cases passed. |
| Command regression | Ran `pnpm test` and `pnpm test:skill` on v26.3.0. | 3,581 passed with 6 skipped, and 305 passed respectively. |
| Static checks | Ran `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD` and checked the review delta for whitespace errors. | Passed. |

**Overall:** The recorder tests now catch all three changes on fake sockets. Neither fix introduced a new regression. The set builder still reports success without producing the requested set on the version specified in #438.

## Confirmed Issues

### 1. A build on Node 24.2.0 still reports success with no set or manifest (HIGH)

- **Location:** `package.json:8,26`, `src/set-builder/main.ts:1015-1018`, `docs/reviews/setlist-controller-438/repro/set-builder.sh:12-16,30`.
- **Attribution:** Introduced by this branch. `git show origin/main:src/set-builder/main.ts` shows the real-path guard at lines 1016-1025. `git log -S'import.meta.main' origin/main..HEAD -- src/set-builder/main.ts` identifies `2bddabdb` (setlist-controller#438 Need Node 24.2, so import.meta.main tells when the set builder is run). The first fix changed the version and proof, leaving the executable unchanged.
- **Real-world trigger:** An existing installation on the minimum specified by #438 builds Sunday's set. A caller relying on exit status can proceed with last week's files.

**Evidence**

```ts
if (import.meta.main) {
  const result = await runBuildSetCli(process.argv.slice(2), { onStdout: console.log, onStderr: console.error });
  process.exitCode = result.code;
}
```

**Failure mode**

The original proof on HEAD returned 0 for both a one-song build and `--bogus`, printed zero summary bytes and created neither file. The ordinary command without `--silent` also returned 0 twice. pnpm printed an unsupported-engine warning and continued. The same inputs gave the same failure before the first fix. The [Node ESM reference](https://nodejs.org/api/esm.html#importmetamain) dates the property to v24.2.0 and the [v24.3.0 release notes](https://nodejs.org/en/blog/release/v24.3.0) list the TypeScript fix. Switching the proof to v24.3.0 made it pass even on the parent.

**Recommended fix**

Keep #438's minimum and use a thin JavaScript module as the executable. Guard it with `import.meta.main` and forward the arguments, streams and exit code to and from the existing TypeScript command. A higher minimum needs an explicit change to #438.

**Remediation brief**

- **Design intent:** Run the parser exactly once on direct and package launches. Imports stay silent. A failed import or rejected build must reach the caller as a failure.
- **Full surface:** Restore 24.2 in `README.md:7`, `docs/install.md:5` and `package.json:8`. Point `package.json:26` and the direct launch at `test/set-builder-command.test.ts:449-452` to the new sibling executable. Document the direct path. Move the guard from `src/set-builder/main.ts:1015-1018`. Keep the export for `test/set-builder-harness.ts:11,92` and usage text for `test/build-set-skill-quotes.test.ts:320-321`. Keep the minimum in the proof and exercise it alongside the usual Node 24 run in CI.
- **Must preserve:** Direct and package working directories, streamed output, exit codes 0/1/2, set and manifest creation, and silent imports. Run the command smoke test at `test/set-builder-command.test.ts:545-556`, both runtime proofs and the skill suite.
- **Do not touch:** Matching, set contents, show creation, the launcher or the recorder checks in C to E.
- **Proof:** Run `sh docs/reviews/setlist-controller-438/repro/set-builder-24.2.sh` from the repository root. This preserves the original proof with file diagnostics. It exits 1 on HEAD and must exit 0 after repair. The v24.3.0 control in B must remain green.

## Reviewed and Dismissed

- held: B. The revised proof passed on both sides of the first fix on v24.3.0.
- held: C. The wrong opening cue failed the restored default test.
- held: D. An extra Go during the wait failed the final two stops and close assertion.
- held: E. The late follow target failed the restored timing assertion without changing packet order.

## Verdict

0 CRITICAL, 1 HIGH, 0 MEDIUM, 0 LOW in this re-check. Finding 1 blocks merge under #438 as written.

## Remediation — 2026-12-30

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (HIGH) | `9b48cceb` leave the entry check and the lowest Node version as they were | red→green: `repro/set-builder-24.2.sh` exits 0, with the set, the manifest and exit 2 for `--bogus`; `repro/set-builder.sh` on 24.3.0 stays green. `git diff origin/main -- src README.md docs/install.md` is empty | 0 | proved by execution |

## Approach decisions

- The Node change is out of this branch and out of #438, in place of a JavaScript entry file. It was there to save 10 lines, and a second entry file would not. This replaces the decision in review 3 to need Node 24.3.
