import { expect } from '@playwright/test';
import { manualPowerSource } from '../src/server/power.ts';
import { SET, startE2eRig, test } from './rig.ts';

test("the Playback Mac row's pre-service check fails on battery at 95% and passes on mains power", async ({ page }) => {
  const power = manualPowerSource({ source: 'ac', percent: 100 });
  const e2e = await startE2eRig({}, SET, { power });

  await page.goto(e2e.producerUrl);
  const row = page.getByRole('region', { name: 'Connections' }).getByRole('listitem', { name: 'Playback Mac' });
  await expect(row.locator('.check-note')).toHaveText(['On mains power.']);
  await expect(row.locator('.connection-arm')).toHaveCount(0);
  await expect(row.getByRole('button', { name: /^(Arm|Disarm|Fire again)$/ })).toHaveCount(0);

  power.set({ source: 'battery', percent: 95 });
  await expect(row.locator('.check-problem')).toHaveText(["On battery at 95%. Plug in the playback Mac's power before the set starts."]);
  await expect(page.locator('.power-warning')).toHaveCount(0);

  await page.goto(e2e.setupUrl);
  const setupRow = page.getByRole('region', { name: 'Connections' }).getByRole('listitem', { name: 'Playback Mac' });
  await expect(setupRow.locator('.check-problem')).toHaveText(["On battery at 95%. Plug in the playback Mac's power before the set starts."]);

  power.set({ source: 'ac', percent: 96 });
  await expect(setupRow.locator('.check-note')).toHaveText(['On mains power.']);
  await expect(setupRow.locator('.check-problem')).toHaveCount(0);
});

test("Dismiss takes the setup screen's battery warning off the top of the screen, and the Playback Mac row still reports the battery", async ({ page }) => {
  const power = manualPowerSource({ source: 'battery', percent: 80 });
  const e2e = await startE2eRig({}, SET, { power });
  await page.goto(e2e.setupUrl);
  const warning = page.locator('.power-warning');
  await expect(warning).toHaveClass(/\blow\b/);

  await warning.getByRole('button', { name: 'Dismiss battery warning', exact: true }).click();

  await expect(warning).toHaveCount(0);
  const row = page.getByRole('region', { name: 'Connections' }).getByRole('listitem', { name: 'Playback Mac' });
  await expect(row.locator('.check-problem')).toHaveText(["On battery at 80%. Plug in the playback Mac's power before the set starts."]);
});
