#!/usr/bin/env bash
# Proof for finding 3 of docs/reviews/setlist-controller-254/pre-pr-review-1.md.
# Runs the partial-write test of test/install-secrets.test.ts from a temp checkout whose path is
# ~115 characters (about 30 characters longer than this worktree), so two lines in
# FAKE_SOPS_RECORD exceed ulimit -f 1 (1024 bytes).
#
#   bash docs/reviews/setlist-controller-254/repro/ulimit-record-overflow.sh
#
# Before the fix: fake-sops is killed by SIGXFSZ (exit 153) writing to FAKE_SOPS_RECORD before
# write-secrets.ts runs, and the test fails (FAIL, exit 1).
# After the fix (e.g. FAKE_SOPS_RECORD: '/dev/null' on that call): the test passes (PASS, exit 0).
set -uo pipefail

ROOT="$(git rev-parse --show-toplevel)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

LONG="$WORK/setlist-controller-254-install-secrets-writer-checkout-path-repro"
mkdir -p "$LONG"
(cd "$ROOT" && git ls-files -co --exclude-standard -z | tar --null -T - -cf - 2>/dev/null) | tar -x -C "$LONG"
ln -s "$ROOT/node_modules" "$LONG/node_modules"

if (cd "$LONG" && pnpm exec vitest run test/install-secrets.test.ts -t "leaves no temporary file holding a secret" >"$WORK/out" 2>&1); then
  grep -E 'Test Files|Tests ' "$WORK/out" | tail -n 2
  echo "PASS"
  exit 0
fi
grep -E 'AssertionError|expected|Received|Test Files|Tests ' "$WORK/out" | head -n 10
echo "FAIL: partial-write test broke on a ${#LONG}-character checkout path"
exit 1
