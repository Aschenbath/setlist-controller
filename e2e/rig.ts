import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test';
import type { CuePoint } from '../src/fake-live/fake-live.ts';
import { leaderPagePath, producerPagePath, SETUP_PAGE, VIEW_PAGE } from '../src/shared/routes.ts';
import type { ManifestSong } from '../src/shared/set-manifest.ts';
import { connectionsConfigs } from '../test/fake-eos.ts';
import { CLOSE_TIMEOUT_MS, closeInOrder, removeManifestFiles, startRig, type CloseStep, type LiveSetup, type Rig, type RigOptions } from '../test/harness.ts';
import { startProxy, type Proxy } from '../test/proxy.ts';

// The real server and the fake Live for one Playwright test, in this process, on ports the OS
// assigns (never Live's 11000 and 11001). The server serves the built page from dist/web, which
// `pnpm test:e2e` builds first. The fake Live's playhead moves only when the test says.

// What the running test has opened, in the order it opened it.
const opened: CloseStep[] = [];

// Has the clean-up close what a test opened, before everything it opened earlier.
export function closeAfterTest<T extends { close(): void | Promise<void> }>(what: string, resource: T): T {
  opened.push({ what, close: () => resource.close() });
  return resource;
}

// Every spec's test, with the clean-up. Playwright takes an automatic fixture down last, so the pages of
// its own fixtures have closed by then. It closes no context a test makes, and one left open keeps its
// pages trying to reach a server that is gone. The budget is over the rig's own, so a rig that cannot
// close names the part of it still open.
export const test = base.extend<{ cleanUp: void }>({
  cleanUp: [
    async ({ browser }, runTest) => {
      await runTest();
      await closeInOrder(
        [
          { what: 'the browser contexts', close: async () => void (await Promise.all(browser.contexts().map((context) => context.close()))) },
          ...opened.splice(0).reverse(),
          { what: 'the set manifests', close: removeManifestFiles },
        ],
        3 * CLOSE_TIMEOUT_MS,
      );
    },
    { auto: true },
  ],
});

// A new, empty folder inside the worktree's dist, never the home folder.
export async function newFolder(): Promise<string> {
  const dist = resolve(import.meta.dirname, '../dist');
  await mkdir(dist, { recursive: true });
  const path = await mkdtemp(join(dist, 'e2e-'));
  closeAfterTest('a folder of the test', { close: () => rm(path, { recursive: true, force: true }) });
  return path;
}

// Writes a connections config with these targets, and gives its path.
export async function writeConnections(targets: Record<string, unknown>): Promise<string> {
  const configs = connectionsConfigs();
  closeAfterTest('the connections config', { close: configs.remove });
  return configs.write(targets);
}

// Two songs in 4/4. Every section name is unique in the set, so a page's text names one section.
export const SET: CuePoint[] = [
  { name: '1 - Intro', time: 0 },
  { name: '1 - Verse', time: 16 },
  { name: '1 - Chorus', time: 32 },
  { name: '1 - End', time: 48 },
  { name: '2 - Opening', time: 64 },
  { name: '2 - Bridge', time: 80 },
  { name: '2 - End', time: 96 },
];
// Cue indexes into SET, and section indexes into song 1.
export const VERSE = 1;
export const CHORUS = 2;

// A set with bad locators, and the warnings the setup screen lists for it, in order: a locator
// with no song number, song 3 with no End, and no song 2 between songs 1 and 3.
export const BAD_SET: CuePoint[] = [
  { name: '1 - Intro', time: 0 },
  { name: 'Count in', time: 8 },
  { name: '1 - End', time: 16 },
  { name: '3 - Opening', time: 32 },
];
export const BAD_SET_WARNINGS = [
  'The locator "Count in" does not read as "<song number> - <section name>".',
  'Song 3 has no End locator.',
  'There is no song 2.',
];

// Build My Life in 4/4, 72 pixels a bar in the Timeline, so 18 pixels a beat; Goodness of God in 6/8.
export const MIXED_SET: CuePoint[] = [
  { name: '1 - Count Off (Build My Life)', time: 0 },
  { name: '1 - Intro', time: 8 },
  { name: '1 - Verse', time: 24 },
  { name: '1 - Pad', time: 40 },
  { name: '1 - End', time: 46 },
  { name: '2 - Intro (Goodness of God)', time: 58 },
  { name: '2 - Chorus', time: 70 },
  { name: '2 - Pad Out', time: 82 },
  { name: '2 - End', time: 88 },
];
export const MIXED_MANIFEST: ManifestSong[] = [
  { title: 'Build My Life', stemsKey: 'G', meter: '4/4' },
  { title: 'Goodness of God', stemsKey: 'A', meter: '6/8' },
];

export type E2eRig = {
  rig: Rig;
  // The server's address, with no path, for a test that types a path of its own.
  baseUrl: string;
  // The leader page, with the rig's leader secret in its path.
  leaderUrl: string;
  // The producer page, with the rig's producer secret in its path.
  producerUrl: string;
  viewerUrl: string;
  // The operator's setup screen. The rig serves on 127.0.0.1, so the page counts as the laptop's.
  setupUrl: string;
};

// A rig whose pages reach the server through a proxy the test can drop or freeze.
export type ProxiedE2eRig = E2eRig & { proxy: Proxy };

// The fake Live holds SET unless the test gives it other locators. The options reach the server,
// such as the connection targets it starts with.
export async function startE2eRig(setup: LiveSetup = {}, cuePoints: CuePoint[] = SET, options: RigOptions = {}): Promise<E2eRig> {
  const rig = closeAfterTest('the rig', await startRig(cuePoints, setup, options));
  return rigAt(rig, rig.server.httpPort);
}

export async function startProxiedE2eRig(setup: LiveSetup = {}, cuePoints: CuePoint[] = SET, options: RigOptions = {}): Promise<ProxiedE2eRig> {
  const rig = closeAfterTest('the rig', await startRig(cuePoints, setup, options));
  const proxy = closeAfterTest('the proxy', await startProxy(rig.server.httpPort));
  return { ...rigAt(rig, proxy.port), proxy };
}

function rigAt(rig: Rig, port: number): E2eRig {
  const base = `http://127.0.0.1:${port}`;
  return {
    rig,
    baseUrl: base,
    leaderUrl: `${base}${leaderPagePath(rig.leaderSecret)}`,
    producerUrl: `${base}${producerPagePath(rig.producerSecret)}`,
    viewerUrl: `${base}${VIEW_PAGE}`,
    setupUrl: `${base}${SETUP_PAGE}`,
  };
}

// A page of a browser context, open once the set is on it. The pages of one context are one browser's tabs.
export async function openTab(context: BrowserContext, url: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(url);
  await expect(page.getByText('Intro').first()).toBeVisible();
  return page;
}

export async function switchToTimeline(page: Page) {
  await page.getByRole('group', { name: 'Leader view' }).getByRole('button', { name: 'Timeline' }).click();
  await expect(page.locator('.timeline-view')).toBeVisible();
}

export async function scrollLeft(page: Page): Promise<number> {
  return page.locator('.timeline-scroll').evaluate((el) => el.scrollLeft);
}

// How far a chart block's top sits from the pinned strip's bottom edge, which the current block scrolls to.
export async function underStrip(page: Page, block: number) {
  const strip = await page.locator('.chart-strip').boundingBox();
  const top = (await page.locator('.chart-block').nth(block).boundingBox())?.y;
  return strip && top !== undefined ? Math.abs(top - (strip.y + strip.height)) : Infinity;
}
