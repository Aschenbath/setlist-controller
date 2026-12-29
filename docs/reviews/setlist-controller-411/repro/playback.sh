#!/usr/bin/env bash
set -euo pipefail

base=7161e5b40dcb4877d92196f8f6808595c33ad7ab
case "${1:-}" in
  previous)
    suite=test/timeline-step.test.ts
    old='Previous inside the song parks'
    before='if (parks) park(section.time, section.time, landings);'
    after="if (parks && direction === 'next') park(section.time, section.time, landings);"
    ;;
  skip)
    suite=test/skip-edit.test.ts
    old='ignores a second set-skip before'
    before='|| countIn || renameWaiting) return;'
    after='|| countIn || (renameWaiting && !askedSkip)) return;'
    ;;
  *) echo 'Choose previous or skip' >&2; exit 2 ;;
esac

scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
git archive HEAD | tar -xf - -C "$scratch"
ln -s "$PWD/node_modules" "$scratch/node_modules"
cp "$suite" "$scratch/current"
git show "$base:$suite" > "$scratch/$suite"
cd "$scratch"

expect_failure() {
  if pnpm exec vitest run "$suite" "$@" > run.log 2>&1; then
    cat run.log
    echo "The fault survived." >&2
    exit 1
  fi
  cat run.log
  grep -Fq "FAIL  $suite >" run.log || exit 2
}

echo 'Base case without the fault'
pnpm exec vitest run "$suite" -t "$old"
cp src/server/playback-controller.ts original
node --input-type=module - "$before" "$after" <<'JS'
import { readFileSync, writeFileSync } from 'node:fs'
const path = 'src/server/playback-controller.ts'
const code = readFileSync(path, 'utf8')
const [before, after] = process.argv.slice(2)
if (code.split(before).length !== 2) throw Error('Expected exactly one matching controller branch')
writeFileSync('mutated', code.replace(before, after))
JS
cp mutated src/server/playback-controller.ts
echo 'Base case with the fault'
expect_failure -t "$old"
cp current "$suite"
cp original src/server/playback-controller.ts
show_rename() {
  if [[ "$1" == skip ]]; then
    node --input-type=module <<'NODE'
import { startController } from './test/controller-rig.ts'
const cuePoints = ['Count Off', 'Verse', 'Chorus +LOOP:2', 'Tag +SKIP', 'Bridge >>> Chorus@1', 'Pad', 'Pad Out', 'End']
  .map((name, index) => ({ name: '1 - ' + name, time: [0, 4, 20, 36, 44, 60, 64, 68][index] }))
const { controller } = startController(cuePoints, { renameCuePoint: (cue, name) => console.log('Rename', cue, name) })
for (const section of [1, 2]) controller.command({ kind: 'set-skip', song: 1, section, skip: true })
controller.fromLive({ kind: 'cue-points', cuePoints })
NODE
  fi
}

echo 'Current suite without the fault'
show_rename "$1"
pnpm exec vitest run "$suite"
cp mutated src/server/playback-controller.ts
echo 'Current suite with the fault'
show_rename "$1"
expect_failure
