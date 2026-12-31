#!/bin/sh
set -eu
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) platform=darwin-arm64 ;;
  Darwin-x86_64) platform=darwin-x64 ;;
  Linux-aarch64) platform=linux-arm64 ;;
  Linux-x86_64) platform=linux-x64 ;;
  *) exit 2 ;;
esac
release=node-v24.2.0-$platform
(
  cd "$tmp"
  curl -fsSLO "https://nodejs.org/dist/v24.2.0/$release.tar.gz"
  curl -fsSLO https://nodejs.org/dist/v24.2.0/SHASUMS256.txt
  grep "  $release.tar.gz$" SHASUMS256.txt | shasum -a 256 -c -
  tar -xzf "$release.tar.gz" "$release/bin/node"
)
mkdir -p "$tmp/test" "$tmp/ETC"
for entry in src node_modules config test/fixtures; do ln -s "$PWD/$entry" "$tmp/$entry"; done
cp package.json "$tmp/"
sed '/^import { expect } from .vitest./d' test/set-builder-harness.ts > "$tmp/test/set-builder-harness.ts"
node --input-type=module -e '
  import {pathToFileURL} from "node:url";
  const {prepareGoldenLibrary} = await import(pathToFileURL(process.argv[1] + "/test/set-builder-harness.ts"));
  await prepareGoldenLibrary(process.argv[1]);
' "$tmp"
export PATH="$tmp/$release/bin:$PATH"
test "$(node -v)" = v24.2.0
node -v
code=0
pnpm --silent build-set grace --date 2026-10-18 --library "$tmp/library" --output-root "$tmp/Sets" \
  --set-manifest "$tmp/manifest.json" --show-folder "$tmp/ETC" > "$tmp/summary" || code=$?
bad=0
pnpm --silent build-set --bogus 2> "$tmp/error" || bad=$?
echo "Build exit $code, usage exit $bad, summary bytes $(wc -c < "$tmp/summary")"
for item in "$tmp/Sets/2026-10-18 Sunday/2026-10-18 Sunday.als" "$tmp/manifest.json"; do if test -s "$item"; then echo "${item##*/} present"; else echo "${item##*/} missing"; fi; done
test "$code" -eq 0
test -s "$tmp/Sets/2026-10-18 Sunday/2026-10-18 Sunday.als"
test -s "$tmp/manifest.json"
test -s "$tmp/summary"
test "$bad" -eq 2
grep -q 'Usage:' "$tmp/error"
