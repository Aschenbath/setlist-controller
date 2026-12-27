#!/usr/bin/env bash
# Proof for finding 4 of docs/reviews/setlist-controller-254/pre-pr-review-1.md (pre-existing, untouched).
# Runs readLeaderSecret from src/server/leader-secret.ts under ulimit -f 0 in a temp folder,
# so writeFile creates the temp file and fails with EFBIG before entering try/finally.
#
#   bash docs/reviews/setlist-controller-254/repro/leader-secret-temp-leftover.sh
#
# Before a fix: leaves a leader-secret.<pid>.<hex> temp file behind (FAIL, exit 1).
# After a fix: leaves zero files in the folder (PASS, exit 0).
set -uo pipefail

ROOT="$(git rev-parse --show-toplevel)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$WORK/support"
bash -c "ulimit -f 0; node -e 'import(\"$ROOT/src/server/leader-secret.ts\").then(m => m.readLeaderSecret(\"$WORK/support\"))'" >"$WORK/out" 2>&1 || true

FILES="$(ls -A "$WORK/support")"
COUNT="$(ls -A "$WORK/support" | wc -l | tr -d ' ')"
grep -m 1 'Error:' "$WORK/out" || true
echo "files_left=$COUNT ${FILES:+(${FILES})}"

if [[ "$COUNT" -eq 0 ]]; then
  echo "PASS"
  exit 0
fi
echo "FAIL: temp file left behind after failed writeFile"
exit 1
