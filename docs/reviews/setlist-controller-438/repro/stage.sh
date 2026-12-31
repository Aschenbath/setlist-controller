#!/bin/sh
set -eu
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/e2e"
for entry in src node_modules test; do ln -s "$PWD/$entry" "$tmp/$entry"; done
cp package.json playwright.config.ts "$tmp/"
cp e2e/rig.ts e2e/webkit-without-window-animations.sh "$tmp/e2e/"
cat > "$tmp/e2e/warning.spec.ts" <<'SPEC'
import { expect } from '@playwright/test';
import { SILENT_BEFORE_LOST_MS } from '../src/server/live-bridge.ts';
import { loaded } from '../test/harness.ts';
import { SET, startProxiedE2eRig, test } from './rig.ts';

test('the bottom border uses the message colour through successive losses', async ({ page }) => {
  const e = await startProxiedE2eRig({ playing: true, position: 20 }, SET);
  const watcher = await e.rig.connectViewer();
  await watcher.snapshot(loaded);
  await page.goto(e.leaderUrl);
  const line = page.getByRole('region', { name: 'Stage status' });
  await expect(line.locator('.stage-status-section')).toBeVisible();
  await e.rig.stopLive();
  e.rig.clock.advance(SILENT_BEFORE_LOST_MS);
  for (const state of ['Live not connected', 'Reconnecting to the server.']) {
    if (state.startsWith('Reconnecting')) e.proxy.drop();
    await expect(line).toHaveText(state);
    const colours = await line.evaluate(el => [
      getComputedStyle(el).borderBottomColor,
      getComputedStyle(el.querySelector('.stage-status-message')!).color,
    ]);
    console.log(state, colours);
    expect.soft(colours[0]).toBe(colours[1]);
  }
});
SPEC
pnpm build
pnpm exec playwright test --config "$tmp/playwright.config.ts" --output "$tmp/results"
