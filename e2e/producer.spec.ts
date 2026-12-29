import { expect } from '@playwright/test';
import { fakeTarget } from '../test/fake-target.ts';
import { SET, startE2eRig, test } from './rig.ts';

test('the producer arms a target on its row, arms it again after a change by hand and disarms it, and an offline target turns red', async ({ page }) => {
  const target = fakeTarget({ name: 'propresenter', label: 'ProPresenter' });
  const e2e = await startE2eRig({}, SET, { targets: [target] });

  await page.goto(e2e.producerUrl);
  const row = page.getByRole('region', { name: 'Connections' }).getByRole('listitem', { name: 'ProPresenter' });
  await expect(row).toContainText('ProPresenter');
  await expect(row).toContainText('Online');
  await expect(row).toContainText('Disarmed');

  await row.getByRole('button', { name: 'Arm', exact: true }).click();
  await expect(row).toContainText('Armed');
  await expect(row.getByRole('button', { name: 'Arm', exact: true })).toBeDisabled();

  target.changeByHand();
  await expect(row).toContainText('Paused by hand');
  await row.getByRole('button', { name: 'Arm', exact: true }).click();
  await expect(row).toContainText('Armed');

  await row.getByRole('button', { name: 'Disarm', exact: true }).click();
  await expect(row).toContainText('Disarmed');
  await expect(row.getByRole('button', { name: 'Disarm', exact: true })).toBeDisabled();

  await expect(row).not.toHaveCSS('border-top-color', 'rgb(229, 72, 77)');
  target.goOffline();
  await expect(row).toContainText('Offline');
  await expect(row).toHaveCSS('border-top-color', 'rgb(229, 72, 77)');
});

test("a target's own buttons show on its row, and pressing one reaches the target", async ({ page }) => {
  const target = fakeTarget({
    name: 'propresenter',
    label: 'ProPresenter',
    buttons: [
      { id: 'clear', label: 'Clear slides' },
      { id: 'logo', label: 'Show logo' },
    ],
  });
  const e2e = await startE2eRig({}, SET, { targets: [target] });

  await page.goto(e2e.producerUrl);
  const row = page.getByRole('region', { name: 'Connections' }).getByRole('listitem', { name: 'ProPresenter' });
  await expect(row).toContainText('Online');
  await expect(row.getByRole('button', { name: 'Fire again', exact: true })).toBeEnabled();
  await expect(row.getByRole('button', { name: 'Clear slides', exact: true })).toBeEnabled();
  await expect(row.getByRole('button', { name: 'Show logo', exact: true })).toBeEnabled();

  await row.getByRole('button', { name: 'Show logo', exact: true }).click();

  await expect.poll(() => target.runs).toEqual(['logo']);
  // Disarmed before the press, and disarmed after it.
  await expect(row.locator('.connection-arm')).toHaveText('Disarmed');
});
