#!/bin/bash
set -euo pipefail

case "${1:-}" in
  key) files=(test/set-builder-edit-key.test.ts test/set-builder-edit-failures.test.ts test/set-manifest.test.ts) ;;
  gap) files=(test/set-builder-durations.test.ts) ;;
  replace) files=(test/set-builder-command.test.ts) ;;
  hang) files=(test/set-builder-lights-chain.test.ts) ;;
  flag) files=(test/build-set-skill-quotes.test.ts) ;;
  *) echo "Usage: bash $0 key|gap|replace|hang|flag [base]" >&2; exit 2 ;;
esac

scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
if [[ ${2:-} == base ]]; then
  git archive fae452e13f2820d3b5484c86f72529d53fc9ea75 | tar -xf - -C "$scratch"
else
  git archive HEAD -- . ':!test' | tar -xf - -C "$scratch"
  cp -R test "$scratch/"
fi
ln -s "$PWD/node_modules" "$scratch/node_modules"
cd "$scratch"

node --input-type=module - "$1" <<'JS'
import { readFileSync, writeFileSync } from 'node:fs';

function change(file, before, after) {
  const source = readFileSync(file, 'utf8');
  if (source.split(before).length !== 2) throw new Error('Expected one matching line in ' + file);
  writeFileSync(file, source.replace(before, () => after));
}

switch (process.argv[2]) {
  case 'key':
    change('src/server/set-manifest.ts', 'if (closed || next.text === last.text) return;', `const chartData = (songs: ManifestSong[]) => JSON.stringify(songs.map(({ stemsKey, ...rest }) => rest));
      if (closed || next.text === last.text || (last.songs.length > 0 && chartData(next.songs) === chartData(last.songs))) return;`);
    break;
  case 'gap':
    change('src/set-builder/set-durations.ts', 'const gap = gapAfter(songs, index);', 'const gap = index === songs.length - 1 ? null : gapAfter(songs, 0);');
    break;
  case 'replace':
    change('src/set-builder/main.ts', '    return { code: 2, stdout, stderr };', "    return { code: (error as NodeJS.ErrnoException).code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION' ? 2 : 1, stdout, stderr };");
    break;
  case 'hang':
    change('src/set-builder/lights.ts', "times.length === 0 ? []", "times[0] !== 'the follow' ? []");
    break;
  case 'flag':
    change('test/build-set-skill-quotes.test.ts', '!flags(usage).includes(flag)', '!usage.includes(flag)');
}
JS

if pnpm exec vitest run "${files[@]}" --maxWorkers=2 > result.log 2>&1; then
  cat result.log
  echo "Missed the $1 regression" >&2
  exit 1
fi
cat result.log
if ! grep -Eq 'FAIL +test/' result.log || ! grep -Eq 'AssertionError|Waited .*chart revision' result.log; then
  echo "Inconclusive run" >&2
  exit 2
fi
echo "Check the failing assertion above against the review for $1."
