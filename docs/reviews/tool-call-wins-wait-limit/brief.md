# Longer wait limit in the test harness

Nick picked this win on 2026-12-29. No issue: this file is the brief.

## What should change, and why

A test that waits for a snapshot gives up after 2 seconds. On a busy Mac a file rename can be held up for longer than
that. The server saves a ProPresenter pick with a rename, so the snapshot comes late and a test fails on code that is
right. The limit goes to 8 seconds.

## How we know it works

- [ ] Given a save whose rename is held for 3 seconds, when a ProPresenter test arms its rig, then the test passes. Before,
      it fails with "Waited 2000ms".
- [ ] When a snapshot never comes, the test still fails, and its error says what it waited for, not only that the test
      timed out.
- [ ] Existing tests still pass, and none is removed or skipped.

## What must stay true

- No change in `src`, in CI, or in what any test asserts.
- The Playwright suite uses the same harness, and its own test timeout stays longer than the wait.
- The limit is not a full cure: a hold-up of more than 8 seconds still fails a test. The pull request says so.

## Risk

Low. Test helper and test config only. Each wait that is truly stuck
takes up to 6 seconds longer to fail.
