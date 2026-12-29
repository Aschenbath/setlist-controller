import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { manualClock } from '../src/server/clock.ts';
import { proPresenterKind } from '../src/server/propresenter.ts';
import { startFakeProPresenter, writeProPresenterConfig } from '../test/fake-propresenter.ts';
import { closeAfterTest, newFolder, SET, startE2eRig, test } from './rig.ts';

// ProPresenter's row on the producer page, from a written connections config naming the fake
// ProPresenter (test/fake-propresenter.ts), which answers from the Phase 0 recordings. The config and
// the picks file go in a folder inside the worktree's dist, removed after the test.

const OCTOBER_25 = { id: '49F3C197-E743-45AB-8670-C53959B82BDC', name: 'Series One - October 25, 2026' };
const LAST_LISTED = 'Series One - August 23, 2026';

// ProPresenter's row on the producer page with its Playlist menu in use, and the same row on a second page.
async function playlistOnTwoPages(page: Page) {
  const pro = closeAfterTest('the fake ProPresenter', await startFakeProPresenter());
  const folder = await newFolder();
  const config = await writeProPresenterConfig(folder, pro.port);
  const kind = proPresenterKind({ statePath: join(folder, 'propresenter-picks.json'), clock: manualClock() });
  const e2e = await startE2eRig({}, SET, { connectionsConfig: config, targetKinds: { propresenter: kind } });
  const open = async (on: Page) => {
    await on.goto(e2e.producerUrl);
    const row = on.getByRole('region', { name: 'Connections' }).getByRole('listitem', { name: 'ProPresenter' });
    const playlist = row.getByRole('combobox', { name: 'Playlist' });
    await expect(playlist).toBeEnabled();
    return { row, playlist, followed: row.locator('.connection-picked') };
  };
  const other = await open(await page.context().newPage());
  await page.bringToFront();
  return { ...(await open(page)), pro, other, live: e2e.rig.live };
}

// The picks here are made with keys on the menu as it stands: selectOption sets the value and sends the change
// itself, so it can't show a choice Safari says nothing of. An "s" picks the next playlist whose name starts with
// one, so from the last of the list it picks October 25, the first.
test('picking the first playlist again sends it each time another producer page has changed it, with the menu still in focus, and Clear slide and Next slide reach ProPresenter', async ({ page }) => {
  const { pro, row, playlist, followed, other } = await playlistOnTwoPages(page);
  await playlist.focus();

  for (let time = 0; time < 3; time += 1) {
    await page.keyboard.press('s');
    await expect(followed).toHaveText(`Playlist: ${OCTOBER_25.name}`);
    await expect(other.followed).toHaveText(`Playlist: ${OCTOBER_25.name}`);
    await other.playlist.selectOption({ label: LAST_LISTED });
    await expect(followed).toHaveText(`Playlist: ${LAST_LISTED}`);
    await expect(playlist.locator('option:checked')).toHaveText(LAST_LISTED);
    // Past the second in which the browser joins the letters typed into one name.
    await page.waitForTimeout(1200);
    await expect(playlist).toBeFocused();
  }

  await row.getByRole('button', { name: 'Clear slide', exact: true }).click();
  await expect.poll(() => pro.requests.filter(({ path }) => path === '/v1/clear/layer/slide').length).toBe(1);
  await row.getByRole('button', { name: 'Next slide', exact: true }).click();
  await expect.poll(() => pro.requests.filter(({ path }) => path === '/v1/presentation/active/next/trigger').length).toBe(1);
});

test('a playlist is still picked by its name, letter by letter, when another producer page changes the playlist on the way', async ({ page }) => {
  const { playlist, followed, other } = await playlistOnTwoPages(page);
  await playlist.focus();

  await page.keyboard.type('Se');
  await expect(followed).toHaveText(`Playlist: ${OCTOBER_25.name}`);
  await other.playlist.selectOption({ label: LAST_LISTED });
  await expect(followed).toHaveText(`Playlist: ${LAST_LISTED}`);
  await page.keyboard.type('ptember');

  await expect(followed).toHaveText('Playlist: September 16, 2026');
  await expect(playlist.locator('option:checked')).toHaveText('September 16, 2026');
  await expect(playlist).toBeFocused();
});

// "Ser" picks August 30, the next one after September 16. Once the other page is back on September 16, "Seri" is
// August 30 again, the choice Safari already holds. While Live plays, the server sends the playhead up to every 50 ms,
// so the page draws the row again before a key held as a person holds it is up.
for (const playing of [false, true]) {
  test(`a name that comes back to the same playlist sends it again when another producer page changed it on the way, with Live ${playing ? 'playing' : 'stopped'}`, async ({ page }) => {
    const { playlist, followed, other, live } = await playlistOnTwoPages(page);
    const september16 = async () => {
      await other.playlist.selectOption((await other.playlist.locator('option', { hasText: 'September 16, 2026' }).last().getAttribute('value'))!);
      await expect(followed).toHaveText('Playlist: September 16, 2026');
    };
    const type = async (letters: string) => {
      for (const letter of letters) await page.keyboard.press(letter, { delay: 80 });
    };
    if (playing) live.setPlaying(true);
    const playhead = setInterval(() => playing && live.advance(12), 12);
    try {
      await september16();
      await playlist.focus();

      await type('Ser');
      await expect(followed).toHaveText('Playlist: Series One - August 30, 2026');
      await september16();
      await type('ies');

      await expect(followed).toHaveText('Playlist: Series One - August 30, 2026');
      await expect(playlist.locator('option:checked')).toHaveText('Series One - August 30, 2026');
    } finally {
      clearInterval(playhead);
    }
  });
}
