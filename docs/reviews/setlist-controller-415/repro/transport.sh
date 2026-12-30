#!/bin/sh
set -eu
unset NO_COLOR
export FORCE_COLOR=0
case "${1:-}" in
  previous) focus='Previous|MD transport bar' ;;
  click) focus='Click|MD transport bar' ;;
  *) echo "Choose previous or click" >&2; exit 2 ;;
esac
root=$(pwd)
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
mkdir "$scratch/base" "$scratch/current"
git archive fae452e13f2820d3b5484c86f72529d53fc9ea75 | tar -xf - -C "$scratch/base"
cp -R web src test e2e config scripts package.json pnpm-workspace.yaml tsconfig.json vite.config.ts vitest.config.ts playwright.config.ts "$scratch/current/"
for side in base current; do
  cd "$scratch/$side"
  ln -s "$root/node_modules" node_modules
  echo "Testing $side with the $1 fault"
  case "$1" in
    previous)
      grep -Fq "send({ kind: 'previous', across: true })" web/src/TimelineView.tsx
      sed "s/send({ kind: 'previous', across: true })/send(playing ? { kind: 'previous' } : { kind: 'previous', across: true })/" web/src/TimelineView.tsx > "$scratch/changed"
      mv "$scratch/changed" web/src/TimelineView.tsx
      ;;
    click)
      printf '\n.click-toggle.on { pointer-events: none; }\n' >> web/src/styles.css
      ;;
  esac
  pnpm build
  if [ "$side" = current ]; then
    pnpm exec vitest run test/timeline-step.test.ts test/click-button.test.ts test/metronome.test.ts test/timeline.test.ts
  fi
  if pnpm exec playwright test --project=chromium-android --timeout=12000 --grep="$focus" > "$scratch/log" 2>&1; then
    cat "$scratch/log"
    echo "$side missed the $1 fault" >&2
    exit 1
  fi
  cat "$scratch/log"
  case "$1" in
    previous)
      grep -Eq '^ *- +3,' "$scratch/log" && grep -Eq '^ *\+ +6,' "$scratch/log" || exit 2
      ;;
    click)
      grep -q 'Click: On' "$scratch/log" && grep -q 'intercepts pointer events' "$scratch/log" || exit 2
      ;;
  esac
  echo "$side caught the $1 fault"
done
