# Clone the set-builder test library instead of copying it

Nick picked this win on 2026-12-29. No issue: this file is the brief.

## What should change, and why

By default, each new set-builder test workspace gets its own copy of a 125-file song library, made file by file. On a
Mac the system's own `cp` can clone the files, which is faster.

## How we know it works

- [ ] Given a Mac, when a test makes a workspace, then its library has the same files, bytes, times and modes as before.
- [ ] When a test changes a file in its library, no other test and not the shared original sees the change.
- [ ] When the copy fails, the test fails with the reason.
- [ ] On Linux, as on CI, the library is copied as it is today.
- [ ] Existing tests still pass, and none is removed or skipped.

## What must stay true

- No change in `src`, in CI, or in what any test asserts.
- Pull request #428 edits the same helper file. This change stays off its lines.

## Risk

Low. Test helper only.
