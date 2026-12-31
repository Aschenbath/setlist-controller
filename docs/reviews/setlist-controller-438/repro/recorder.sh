#!/bin/sh
set -eu
case "${1:-}" in
  park|manual|follow|files) mode=$1 ;;
  *) exit 2 ;;
esac
root=$PWD
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/test" "$tmp/scripts/eos"
for path in src node_modules test/fixtures; do ln -s "$root/$path" "$tmp/$path"; done
cp package.json "$tmp/"
cp test/set-builder-harness.ts "$tmp/test/"
cp scripts/eos/eososc.py "$tmp/scripts/eos/"
file=test/eos-recording-scripts.test.ts
rec=scripts/eos/record-eos-fixtures.py
python3 - "$mode" "$rec" "$tmp/$rec" <<'PY'
from pathlib import Path
import sys
mode, src, dst = sys.argv[1:]
before, after = {
    "park": ("park(rec, 8)  # park on the last cue", "park(rec, 7)  # park on the last cue"),
    "manual": ('    print("WAITING', '    rec.send("/eos/cues/1/fire")\n    print("WAITING'),
    "follow": ('("/eos/cue/99/1/fire",), 1.0,', '("/eos/cue/99/1/fire",), 2.0,'),
    "files": ('name + ".json"', 'name + ".capture"'),
}[mode]
text = Path(src).read_text()
assert text.count(before) == 1, before
Path(dst).write_text(text.replace(before, after))
PY
run() {
  echo "$mode $1"
  if pnpm exec vitest run --root "$tmp" "$file" > "$tmp/log" 2>&1; then
    tail -6 "$tmp/log"
    result=green
  else
    grep -E "FAIL  |Tests  |AssertionError:|Error: ENOENT" "$tmp/log" | tail -8
    grep -q 'Tests .*failed' "$tmp/log" || exit 2
    result=red
  fi
}
git show eab429265d8e2dbbb4168d4712b26c40786263c6:"$file" > "$tmp/$file"
run base
test "$result" = red || exit 2
cp "$file" "$tmp/$file"
run current
if test "$mode" = files; then
  test "$result" = green
else
  test "$result" = red
fi
