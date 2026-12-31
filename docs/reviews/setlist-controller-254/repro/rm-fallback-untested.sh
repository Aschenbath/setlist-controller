#!/usr/bin/env bash
# Proof for finding 2 of docs/reviews/setlist-controller-254/pre-pr-review-1.md.
# Copies HEAD into a temp folder, removes the .catch(...) fallback on rm(temporary) in
# src/install/write-secrets.ts, and runs test/install-secrets.test.ts.
#
#   bash docs/reviews/setlist-controller-254/repro/rm-fallback-untested.sh
#
# Before a fallback-failure test is added: the mutated code passes every test (SURVIVED, exit 1).
# After a test makes rm(temporary) fail (e.g. chflags uappend on support): the test fails on
# the mutation (CAUGHT, exit 0).
set -uo pipefail

ROOT="$(git rev-parse --show-toplevel)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$WORK/copy"
(cd "$ROOT" && git ls-files -co --exclude-standard -z | tar --null -T - -cf - 2>/dev/null) | tar -x -C "$WORK/copy"
ln -s "$ROOT/node_modules" "$WORK/copy/node_modules"

node -e '
const fs = require("node:fs");
const p = process.argv[1];
const before = fs.readFileSync(p, "utf8");
const after = before.replace(
  /await rm\(temporary, \{ force: true \}\)\.catch\(\(error: unknown\) => \{\n\s+console\.error\(`Could not delete[^`]+`\);\n\s+\}\);/,
  "await rm(temporary, { force: true });"
);
if (before === after) {
  console.error("Mutation did not match write-secrets.ts");
  process.exit(2);
}
fs.writeFileSync(p, after);
' "$WORK/copy/src/install/write-secrets.ts"

if (cd "$WORK/copy" && pnpm exec vitest run test/install-secrets.test.ts >"$WORK/out" 2>&1); then
  grep -E 'Test Files|Tests ' "$WORK/out" | tail -n 2
  echo "SURVIVED: removing the rm cleanup .catch() fallback passed every test"
  exit 1
fi
grep -E 'FAIL |Test Files|Tests ' "$WORK/out" | tail -n 5
echo "CAUGHT"
exit 0
