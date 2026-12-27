#!/usr/bin/env bash
# Proof for finding 1 of docs/reviews/setlist-controller-254/pre-pr-review-1.md.
# Runs src/install/write-secrets.ts with HOME in a temp folder whose .config/setlist-controller
# folder is mode 0600 (readable/writable by owner, missing +x, as after an accidental chmod 600
# on the folder). No temporary file is created when open() fails with EACCES.
#
#   bash docs/reviews/setlist-controller-254/repro/false-secret-leftover-alarm.sh
#
# Before the fix: exits 1, prints a second stderr line claiming a non-existent temporary file
# "holds a secret ... Delete it by hand" (FAIL, script exits 1).
# After the fix: exits 1, prints only the single "Could not write" line, no "Could not delete"
# line, and leaves no file in the folder (PASS, script exits 0).
set -uo pipefail

ROOT="$(git rev-parse --show-toplevel)"
WORK="$(mktemp -d)"
trap 'chmod -R u+rwx "$WORK" 2>/dev/null; rm -rf "$WORK"' EXIT

mkdir -p "$WORK/home/.config/setlist-controller"
chmod 0600 "$WORK/home/.config/setlist-controller"

env -i HOME="$WORK/home" PATH="$(dirname "$(command -v node)"):/usr/bin:/bin" \
  LEADER_SECRET=0f1e2d3c4b5a69788796a5b4c3d2e1f0 PRODUCER_SECRET=a1b2c3d4e5f60718293a4b5c6d7e8f90 \
  PCO_CLIENT_ID=client-id-5e7a9c PCO_SECRET=pco-secret-3b8d1f \
  node "$ROOT/src/install/write-secrets.ts" >"$WORK/stdout" 2>"$WORK/stderr"
CODE=$?

chmod 0755 "$WORK/home/.config/setlist-controller"
LEFT="$(ls -A "$WORK/home/.config/setlist-controller" | wc -l | tr -d ' ')"
LINES="$(wc -l < "$WORK/stderr" | tr -d ' ')"

sed "s#$WORK#<work>#g" "$WORK/stderr"
echo "exit=$CODE stderr_lines=$LINES files_in_token_dir=$LEFT"

if [[ "$CODE" -eq 1 && "$LINES" -eq 1 && "$LEFT" -eq 0 ]] && ! grep -q 'Could not delete' "$WORK/stderr"; then
  echo "PASS"
  exit 0
fi
echo "FAIL: false cleanup alarm printed for a temp file that was never created"
exit 1
