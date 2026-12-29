import { expect, type Page } from '@playwright/test';
import type { CuePoint } from '../src/fake-live/fake-live.ts';
import { loaded } from '../test/harness.ts';
import { startE2eRig, test } from './rig.ts';

// Song 1 opens on a Count Off of 2 bars of 4/4; song 2 has none. Every section name is unique in the
// set, so a page's text names one section. Listed in time order, so a cue's index is its place.
const SET: CuePoint[] = [
  { name: '1 - Count Off (Build My Life)', time: 0 },
  { name: '1 - Intro', time: 8 },
  { name: '1 - Verse', time: 24 },
  { name: '1 - Bridge', time: 40 },
  { name: '1 - End', time: 56 },
  { name: '2 - Opening (Goodness of God)', time: 64 },
  { name: '2 - Chorus', time: 72 },
  { name: '2 - End', time: 80 },
];
const COUNT_OFF_CUE = 0;
const BRIDGE = 3;
// Song 2's first locator.
const GOODNESS_OPENING_CUE = 5;

const JUMP = '/live/song/cue_point/jump';
const START = '/live/song/start_playing';
const CONTINUE = '/live/song/continue_playing';
const SET_TIME = '/live/song/set/current_song_time';

// The song's own heading, and its Count in button, whose name carries its reason when it has one.
const song = (page: Page, title: string) => page.locator('section.song').filter({ has: page.getByRole('heading', { name: title }) });
const countIn = (page: Page, title: string) => song(page, title).locator('button.count-in');
// The transport row's Count in, beside Fade out, for the song the playhead is in.
const topCountIn = (page: Page) => page.locator('section.transport button.count-in');
// The transport row's Play from start, beside the top Count in, for the song the playhead is in.
const topPlayFromStart = (page: Page) => page.locator('section.transport button.play-from-start');
// The transport row's Previous song and Next song, after Play.
const previousSong = (page: Page) => page.locator('section.transport button.song-step').filter({ hasText: /^Previous song$/ });
const nextSong = (page: Page) => page.locator('section.transport button.song-step').filter({ hasText: /^Next song$/ });
// The tap targets' labels: the sections of the song the playhead is in.
const tapTargets = (page: Page) => page.locator('.jump-targets button');

test('Previous song and Next song move the playhead to the first section of another song while Live is stopped, so a tap and the top Count in need no scroll', async ({ page }) => {
  // Stopped on song 1's Verse.
  const e2e = await startE2eRig({ playing: false, position: 24 }, SET);
  const watcher = await e2e.rig.connectViewer();
  await watcher.snapshot((snapshot) => loaded(snapshot) && snapshot.position === 24);
  await page.goto(e2e.leaderUrl);

  // The eight transport buttons wrap rather than lie over one another, on the phone too. evaluateAll
  // reads the page as it is, so wait until it draws all eight.
  await expect(page.locator('section.transport button')).toHaveCount(8);
  const boxes = await page.locator('section.transport button').evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().toJSON() as DOMRect));
  expect(boxes).toHaveLength(8);
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      const overlap = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      expect(overlap, `${JSON.stringify(a)} and ${JSON.stringify(b)}`).toBe(false);
    }
  }

  // Song 1 is the set's first.
  await expect(previousSong(page)).toBeDisabled();
  await expect(nextSong(page)).toBeEnabled();

  // Next song: one jump to song 2's first locator, and nothing plays.
  await nextSong(page).click();
  await expect.poll(() => e2e.rig.received(JUMP).map((message) => message.args)).toEqual([[GOODNESS_OPENING_CUE]]);
  await watcher.snapshot((snapshot) => snapshot.position === 64 && snapshot.now?.song === 2 && snapshot.jump === null);
  await expect(tapTargets(page)).toHaveText(['Opening', 'Chorus']);
  // Song 2 is the set's last.
  await expect(nextSong(page)).toBeDisabled();
  await expect(previousSong(page)).toBeEnabled();

  // Previous song: back to song 1's Count Off.
  await previousSong(page).click();
  await expect.poll(() => e2e.rig.received(JUMP).map((message) => message.args)).toEqual([[GOODNESS_OPENING_CUE], [COUNT_OFF_CUE]]);
  await watcher.snapshot((snapshot) => snapshot.position === 0 && snapshot.now?.song === 1 && snapshot.jump === null);
  await expect(tapTargets(page)).toHaveText(['Count Off', 'Intro', 'Verse', 'Bridge']);
  expect(e2e.rig.received(START)).toEqual([]);
  expect(watcher.received.some((snapshot) => snapshot.playing)).toBe(false);

  // A tap on Bridge in the tap targets, then the top Count in, counts in to it.
  await page.locator('.jump-targets').getByRole('button', { name: 'Bridge' }).click();
  await watcher.snapshot((snapshot) => snapshot.position === 40);
  await topCountIn(page).click();
  await expect.poll(() => e2e.rig.received(SET_TIME).map((message) => message.args)).toEqual([[36]]);
  await expect.poll(() => e2e.rig.received(START).length).toBe(1);
  const counting = await watcher.snapshot((snapshot) => snapshot.countIn);
  expect(counting.jump).toEqual({ song: 1, section: BRIDGE });

  // During the count both are disabled.
  await expect(previousSong(page)).toBeDisabled();
  await expect(nextSong(page)).toBeDisabled();

  // Song 1's End, between the two songs, is in no song.
  e2e.rig.live.setPlaying(false);
  e2e.rig.live.setPosition(56);
  await watcher.snapshot((snapshot) => !snapshot.playing && snapshot.position === 56 && snapshot.now === null);
  await expect(previousSong(page)).toBeDisabled();
  await expect(nextSong(page)).toBeDisabled();
});

test("Click, a heading's Count in, the top Play from start and Play reach Live, and Play does on the producer page too", async ({ page }) => {
  const e2e = await startE2eRig({ playing: false, position: 40 }, SET);
  const { rig } = e2e;
  const watcher = await rig.connectViewer();
  await watcher.snapshot((snapshot) => loaded(snapshot) && snapshot.position === 40);
  await page.goto(e2e.leaderUrl);

  await page.getByRole('button', { name: 'Click: Off' }).click();
  await expect(page.getByRole('button', { name: 'Click: On' })).toBeVisible();
  expect(rig.live.metronome()).toBe(true);
  await page.getByRole('button', { name: 'Click: On' }).click();
  await expect(page.getByRole('button', { name: 'Click: Off' })).toBeVisible();
  expect(rig.live.metronome()).toBe(false);

  await countIn(page, 'Build My Life').click();
  await expect.poll(() => rig.received(SET_TIME).map((message) => message.args)).toEqual([[36]]);
  const counting = await watcher.snapshot((snapshot) => snapshot.countIn);
  expect(counting.jump).toEqual({ song: 1, section: BRIDGE });
  await expect(page.locator('.now-jump')).toHaveText('Count in to Bridge.');

  rig.live.setPlaying(false);
  rig.live.setPosition(72);
  await watcher.snapshot((snapshot) => !snapshot.playing && snapshot.position === 72);
  const jumps = rig.received(JUMP).length;
  await topPlayFromStart(page).click();
  await expect.poll(() => rig.received(JUMP).slice(jumps).map((message) => message.args)).toEqual([[GOODNESS_OPENING_CUE]]);
  await expect.poll(() => rig.received(START).length).toBe(2);

  for (const [url, resumes] of [
    [e2e.leaderUrl, 1],
    [e2e.producerUrl, 2],
  ] as const) {
    const play = page.locator('section.transport button.play');
    await page.goto(url);
    await expect(play).toBeDisabled();
    rig.live.setPlaying(false);
    await play.click();
    await expect.poll(() => rig.received(CONTINUE).length).toBe(resumes);
    await expect(play).toBeDisabled();
  }
  expect(rig.received(START)).toHaveLength(2);
});
