#!/bin/sh
set -eu
base=c53661cd5b1bf031cf8d23a92906afb859275d49
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git archive HEAD config src web test package.json tsconfig.json vitest.config.ts | tar -x -C "$work"
ln -s "$PWD/node_modules" "$work/node_modules"
case "${1:-}" in
  capo)
    suite=test/chart-capo.test.ts
    source=src/shared/chart.ts
    change='s/  const typedIn =/  if (keyShift(keys.chartKey, keys.stemsKey)) return (typed: string) => typed; const typedIn =/'
    ;;
  numbers)
    suite=test/chart-numbers.test.ts
    source=src/shared/chart.ts
    change='s/if (keys.numbers) {/if (keys.numbers) { if (keys.stemsKey === null) return moved;/'
    ;;
  display)
    suite=test/device-settings.test.ts
    source=web/src/device-settings.ts
    change='s/  storeKey(storage, displayKey(part), display);/  for (const other of PARTS) if (other !== part) storeKey(storage, displayKey(other), null); storeKey(storage, displayKey(part), display);/'
    ;;
  *) echo 'Choose capo, numbers or display.' >&2; exit 2 ;;
esac
git show "$base:$suite" > "$work/test/before.test.ts"
cp "$suite" "$work/$suite"
sed "$change" "$source" > "$work/$source"
if cmp -s "$source" "$work/$source"; then echo 'Mutation did not apply.' >&2; exit 2; fi
cd "$work"
for file in test/before.test.ts "$suite"; do
  if pnpm exec vitest run "$file" > result.log 2>&1; then
    cat result.log
    echo "$file missed the $1 regression."
    exit 1
  fi
  if ! grep -q 'AssertionError' result.log; then cat result.log; exit 2; fi
  grep -E 'FAIL |AssertionError' result.log
done
echo "Both suites caught the $1 regression."
