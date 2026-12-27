#!/usr/bin/env bash
# Proof for finding 1 of pre-pr-review-1.md. Mutates src/install/seed-secrets.ts in a scratch copy of HEAD so the
# refused-argument error echoes the refused argument on stderr (violating the invariant that a mistyped secret argument
# is never printed), then runs test/seed-secrets.test.ts against the mutated copy.
#
#   bash docs/reviews/setlist-controller-257/repro/refused-arg-echoed.sh
#
# Before the fix, every test passes (SURVIVED, exit 1). After the fix, the refused-argument tests fail on the mutated
# code (CAUGHT, exit 0).
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

cp -R "$ROOT/src" "$ROOT/test" "$ROOT/package.json" "$ROOT/tsconfig.json" "$WORK/"
if [[ -f "$ROOT/vitest.config.ts" ]]; then cp "$ROOT/vitest.config.ts" "$WORK/"; fi
ln -s "$ROOT/node_modules" "$WORK/node_modules"

node -e '
const fs = require("node:fs");
const file = process.argv[1];
const before = fs.readFileSync(file, "utf8");
const after = before.replace(
  "The seed takes no arguments, so nothing was seeded.",
  "Unknown argument ${args[0]}. The seed takes no arguments, so nothing was seeded.",
);
if (after === before) {
  console.error("Mutation target not found in seed-secrets.ts");
  process.exit(2);
}
fs.writeFileSync(file, after);
' "$WORK/src/install/seed-secrets.ts"

if (cd "$WORK" && pnpm exec vitest run test/seed-secrets.test.ts >"$WORK/vitest.log" 2>&1); then
  grep -E 'Tests|Test Files' "$WORK/vitest.log" || true
  echo "SURVIVED"
  exit 1
else
  grep -E 'FAIL|Tests|Test Files' "$WORK/vitest.log" | head -n 10 || true
  echo "CAUGHT"
  exit 0
fi
