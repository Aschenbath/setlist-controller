import { expect } from '@playwright/test';
import { loaded } from '../test/harness.ts';
import { startE2eRig, test } from './rig.ts';

const STOP = '/live/song/stop_playing';

test('Fade out and Fade in reach Live, a short press on Stop sends nothing, and a full hold stops Live', async ({ page }) => {
  const e2e = await startE2eRig({ playing: true, position: 0, tracks: [{ name: 'Drums', grouped: false, volume: 0.75 }] });
  const watcher = await e2e.rig.connectViewer();
  await watcher.snapshot((snapshot) => loaded(snapshot) && snapshot.playing);
  await page.goto(e2e.leaderUrl);

  await page.getByRole('button', { name: 'Fade out' }).tap();
  await expect.poll(() => e2e.rig.received('/live/track/get/volume').length).toBe(1);
  // Live answers the read ahead of a playhead report sent after it, so once that is seen the steps run.
  e2e.rig.live.advance(500);
  await watcher.snapshot((snapshot) => snapshot.position === 1);
  await e2e.rig.advanceConnected(6000);
  await watcher.snapshot((snapshot) => snapshot.fade === 'silent' && snapshot.playing);
  await page.getByRole('button', { name: 'Fade in' }).tap();
  await watcher.snapshot((snapshot) => snapshot.fade === 'in');
  await e2e.rig.advanceConnected(6000);
  await expect.poll(() => e2e.rig.live.volumes()).toEqual([0.75]);

  const stop = page.getByRole('button', { name: 'Stop Hold to stop' });
  await stop.hover();

  // A brush of the button: well short of the second's hold.
  await page.mouse.down();
  await page.waitForTimeout(300);
  await page.mouse.up();
  // Past the full second from the press, so a stop the release failed to cancel would have gone.
  await page.waitForTimeout(1200);
  expect(e2e.rig.received(STOP)).toEqual([]);
  expect(watcher.received.at(-1)?.playing).toBe(true);

  // A full hold.
  await page.mouse.down();
  await expect(stop).toHaveClass(/holding/);
  await page.waitForTimeout(1200);
  await page.mouse.up();

  await expect.poll(() => e2e.rig.received(STOP).length).toBe(1);
  await watcher.snapshot((snapshot) => !snapshot.playing);
});

// Each snapshot draws the button again, with a new callback for its hold.
test('a hold on Stop goes on when a snapshot arrives during it', async ({ page }) => {
  const e2e = await startE2eRig({ playing: true, position: 0 });
  const watcher = await e2e.rig.connectViewer();
  await watcher.snapshot((snapshot) => loaded(snapshot) && snapshot.playing);
  await page.goto(e2e.leaderUrl);
  await expect(page.getByText('bar 1 of 4')).toBeVisible();
  const stop = page.getByRole('button', { name: 'Stop Hold to stop' });
  await stop.hover();

  await page.mouse.down();
  await expect(stop).toHaveClass(/holding/);
  e2e.rig.live.setPosition(4);
  await expect(page.getByText('bar 2 of 4')).toBeVisible();
  expect(e2e.rig.received(STOP)).toEqual([]);

  await expect.poll(() => e2e.rig.received(STOP).length).toBe(1);
  await page.mouse.up();
});

// Playwright's touchscreen only taps, so a held finger is sent as the touch pointer events the
// iPad fires. A touch the browser takes back (a scroll, a callout) cancels the hold.
test('a touch on Stop that the browser cancels sends nothing, and a full touch hold stops Live', async ({ page }) => {
  const e2e = await startE2eRig({ playing: true, position: 0 });
  const watcher = await e2e.rig.connectViewer();
  await watcher.snapshot((snapshot) => loaded(snapshot) && snapshot.playing);
  await page.goto(e2e.leaderUrl);
  const stop = page.getByRole('button', { name: 'Stop Hold to stop' });
  const touch = { pointerType: 'touch', pointerId: 2, isPrimary: true, button: 0 };
  // A dispatched event can land the moment the button renders, before its hold is set up, which no
  // finger can do. Wait until the button is stable, as a real press does.
  await stop.click({ trial: true });

  await stop.dispatchEvent('pointerdown', touch);
  await expect(stop).toHaveClass(/holding/);
  await page.waitForTimeout(300);
  await stop.dispatchEvent('pointercancel', touch);
  // Past the full second from the touch, so a stop the cancel failed to stop would have gone.
  await page.waitForTimeout(1200);
  expect(e2e.rig.received(STOP)).toEqual([]);
  expect(watcher.received.at(-1)?.playing).toBe(true);

  await stop.dispatchEvent('pointerdown', touch);
  await page.waitForTimeout(1200);
  await stop.dispatchEvent('pointerup', touch);

  await expect.poll(() => e2e.rig.received(STOP).length).toBe(1);
  await watcher.snapshot((snapshot) => !snapshot.playing);
});
