import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, utimes, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isWeeklyShowElsewhere } from '../src/set-builder/weekly-show.ts';
import { saveTime } from './fake-eos.ts';
import { closeAfterEach, FALL_LIKE_RAIN, NOVEMBER_1, planningCenter, tokenFile } from './planning-center-set.ts';
import {
  addShowFile,
  addTemplateShow,
  buildPaths,
  copySongAs,
  createWorkspace,
  DATE,
  GOODNESS,
  projectFolder,
  runBuildSet,
  setPath,
  snapshotFolder,
  type Workspace,
} from './set-builder-harness.ts';
import { showBytes } from './set-builder-lights-harness.ts';

// The weekly show file a build makes (setlist-controller#499): a copy of the newest template show file in the show
// folder, named for the date of the set. Every test runs the command as the operator runs it and reads what it prints
// and what the show folder then holds. Every build passes --show-folder with a folder in its workspace: the command's
// default is the real Eos show folder, ~/Documents/ETC. No test talks to Eos, and no real show file is a fixture.

closeAfterEach();
// The moment a time in a show file's name names, read as the Mac's local time, in milliseconds; NaN for a text of
// another form.
function momentOf(time: string): number {
  const parts = /^(\d{4})-(\d{2})-(\d{2}) (\d{2})-(\d{2})-(\d{2})$/.exec(time)?.slice(1).map(Number);
  if (parts === undefined) return Number.NaN;
  const [year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0] = parts;
  return new Date(year, month - 1, day, hour, minute, second).getTime();
}

// The names of the files in the workspace's show folder, sorted.
async function showFiles(workspace: Workspace): Promise<string[]> {
  return (await readdir(workspace.showFolder)).toSorted();
}

// The time in a weekly show file's name for the set of DATE, `Church Sunday 2026-10-18 <time>.esf3d`, or undefined for a
// file of any other name.
const weeklyTime = (name: string) => /^Church Sunday 2026-10-18 (\d{4}-\d{2}-\d{2} \d{2}-\d{2}-\d{2})\.esf3d$/.exec(name)?.[1];

// The one new file in the show folder since `before`, a weekly show file for the set of DATE, and its bytes.
async function newWeekly(workspace: Workspace, before: string[]): Promise<{ name: string; bytes: Buffer }> {
  const added = (await showFiles(workspace)).filter((name) => !before.includes(name));
  expect(added).toHaveLength(1);
  const [name = ''] = added;
  expect(weeklyTime(name), name).toBeDefined();
  return { name, bytes: await readFile(join(workspace.showFolder, name)) };
}

describe('pnpm build-set, the weekly show file', { timeout: 30_000 }, () => {
  it('copies the template show file to a weekly show file named for the date of the set and the time of the copy, and names it and the three steps to open it after the set path', async () => {
    const workspace = await createWorkspace();
    const bytes = showBytes('the template show file');
    const template = await addTemplateShow(workspace, '2026-11-10 09-00-00', bytes);

    // The name holds whole seconds, so the copy's second starts no earlier than a second before the run.
    const before = Date.now() - 1000;
    const result = await runBuildSet(['grace', '--date', DATE, ...buildPaths(workspace)]);
    const after = Date.now();

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    const files = await showFiles(workspace);
    expect(files).toHaveLength(2);
    expect(files).toContain(basename(template));
    const [weekly = ''] = files.filter((name) => name !== basename(template));
    const copied = momentOf(weeklyTime(weekly) ?? '');
    expect(copied > before && copied <= after, `${weekly} names a time from ${new Date(before).toString()} to ${new Date(after).toString()}`).toBe(true);
    expect((await readFile(join(workspace.showFolder, weekly))).equals(bytes)).toBe(true);
    expect((await readFile(template)).equals(bytes)).toBe(true);
    expect(result.stdout).toBe(
      [
        '2026-10-18 Sunday',
        '1. This Is Amazing Grace  bar 1  98 BPM  4/4',
        setPath(workspace),
        `Weekly show file: ${join(workspace.showFolder, weekly)}`,
        `Open it in ETCnomad: File, Open; ${weekly}; OK.`,
        '',
      ].join('\n'),
    );
  });

  it('copies the template show file whose name holds the latest time, whichever was written first or last', async () => {
    const workspace = await createWorkspace();
    // Written oldest, newest, middle, and the newest by name is the oldest by modification time, so neither the order
    // the folder lists them in nor a file's own dates pick it.
    const oldest = await addTemplateShow(workspace, '2026-11-09 23-59-59', showBytes('the oldest save'));
    const newest = await addTemplateShow(workspace, '2026-11-10 09-00-00', showBytes('the newest save'));
    const middle = await addTemplateShow(workspace, '2026-11-10 08-59-59', showBytes('the middle save'));
    await utimes(newest, 1_700_000_000, 1_700_000_000);
    await utimes(oldest, 1_750_000_000, 1_750_000_000);
    await utimes(middle, 1_760_000_000, 1_760_000_000);
    const before = await showFiles(workspace);

    const result = await runBuildSet(['grace', '--date', DATE, ...buildPaths(workspace)]);

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    const weekly = await newWeekly(workspace, before);
    expect(weekly.bytes.equals(showBytes('the newest save'))).toBe(true);
    expect(result.stdout.trimEnd().split('\n').slice(-2)).toEqual([`Weekly show file: ${join(workspace.showFolder, weekly.name)}`, `Open it in ETCnomad: File, Open; ${weekly.name}; OK.`]);
  });

  it('copies the template show file with the latest save time when files with different capitals sit side by side', async () => {
    const workspace = await createWorkspace();
    // "Template" sorts before "template" by full file name, so picking the greatest name would take the older save.
    await addShowFile(workspace, 'Church Sunday template', '2026-11-10 09-00-00', showBytes('the older save'));
    await addShowFile(workspace, 'Church Sunday Template', '2026-11-11 09-00-00', showBytes('the newer save'));
    const before = await showFiles(workspace);

    const result = await runBuildSet(['grace', '--date', DATE, ...buildPaths(workspace)]);

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    const weekly = await newWeekly(workspace, before);
    expect(weekly.bytes.equals(showBytes('the newer save'))).toBe(true);
  });

  it('takes no file for the template but one named <template show name> <time>.esf3d, whatever later time another name holds', async () => {
    const workspace = await createWorkspace();
    await addTemplateShow(workspace, '2026-11-10 09-00-00', showBytes('the template show file'));
    // Each holds a later time than the template's, so one taken for a template would be the newest.
    await addShowFile(workspace, 'Church Sunday', '2026-10-18 2027-01-01 00-00-00', showBytes('a weekly show file'));
    await addShowFile(workspace, 'Church Sunday', '2027-01-02 00-00-00', showBytes('a show named by the prefix alone'));
    await addShowFile(workspace, 'Church Sunday template old', '2027-01-03 00-00-00', showBytes('a show whose name starts with the template show name'));
    await addShowFile(workspace, 'Church Sunday template', '2027-01-05', showBytes('a file with a date and no time'));
    await writeFile(join(workspace.showFolder, 'Church Sunday template.esf3d'), showBytes('a file with no time'));
    await writeFile(join(workspace.showFolder, 'Church Sunday template 2027-01-06 00-00-00.esf3d.bak'), showBytes('a file of another extension'));
    await writeFile(join(workspace.showFolder, 'Church Sunday template 2027-01-07 00-00-00.esf'), showBytes('a show file of an older Eos'));
    await mkdir(join(workspace.showFolder, 'Church Sunday template 2027-01-08 00-00-00.esf3d'));
    await mkdir(join(workspace.showFolder, 'Archive'));
    await writeFile(join(workspace.showFolder, 'Archive/Church Sunday template 2027-01-09 00-00-00.esf3d'), showBytes('a template in a folder inside the show folder'));
    const before = await showFiles(workspace);
    const snapshot = await snapshotFolder(workspace.showFolder);

    const result = await runBuildSet(['grace', '--date', DATE, ...buildPaths(workspace)]);

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    const weekly = await newWeekly(workspace, before);
    expect(weekly.bytes.equals(showBytes('the template show file'))).toBe(true);
    // Every file that was there is there still, with its bytes.
    expect(await snapshotFolder(workspace.showFolder)).toMatchObject(snapshot ?? {});
  });
});

describe('pnpm build-set --replace, the weekly show file of a rebuild', { timeout: 30_000 }, () => {
  it('makes a newer weekly show file from the newest template and leaves the older weekly show file in place', async () => {
    const workspace = await createWorkspace();
    await addTemplateShow(workspace, '2026-11-10 09-00-00', showBytes('the template as first saved'));
    const args = ['grace', '--date', DATE, ...buildPaths(workspace)];
    expect((await runBuildSet(args)).code).toBe(0);
    const [first = '', ...others] = (await showFiles(workspace)).filter((name) => weeklyTime(name) !== undefined);
    expect(others).toEqual([]);
    expect((await readFile(join(workspace.showFolder, first))).equals(showBytes('the template as first saved'))).toBe(true);
    await addTemplateShow(workspace, '2026-11-11 09-00-00', showBytes('the template as saved again'));
    const before = await showFiles(workspace);
    const snapshot = await snapshotFolder(workspace.showFolder);

    const result = await runBuildSet([...args, '--replace', projectFolder(workspace)]);

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    const second = await newWeekly(workspace, before);
    expect(second.bytes.equals(showBytes('the template as saved again'))).toBe(true);
    expect((weeklyTime(second.name) ?? '') > (weeklyTime(first) ?? ''), `${second.name} is newer than ${first}`).toBe(true);
    expect(result.stdout.trimEnd().split('\n').slice(-2)).toEqual([`Weekly show file: ${join(workspace.showFolder, second.name)}`, `Open it in ETCnomad: File, Open; ${second.name}; OK.`]);
    // Both templates and the first weekly show file are there still, each with its bytes: four files in all.
    expect(await snapshotFolder(workspace.showFolder)).toMatchObject(snapshot ?? {});
    expect(await showFiles(workspace)).toHaveLength(4);
  });

  // Two builds for one date within one second would give the weekly show file one name. Weekly show files already named
  // for this second and the two after it stand in for the earlier builds, so the copy meets a name that is taken.
  it('never replaces a weekly show file whose name its own would be: it takes the name of a later second', { timeout: 30_000 }, async () => {
    const workspace = await createWorkspace();
    await addTemplateShow(workspace, '2026-11-10 09-00-00', showBytes('the template show file'));
    const now = Date.now();
    const taken = [0, 1000, 2000].map((later) => saveTime(new Date(now + later)));
    for (const time of taken) await addShowFile(workspace, 'Church Sunday', `2026-10-18 ${time}`, showBytes(`the weekly show file of ${time}`));
    const before = await showFiles(workspace);
    const snapshot = await snapshotFolder(workspace.showFolder);

    const result = await runBuildSet(['grace', '--date', DATE, ...buildPaths(workspace)]);

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    const weekly = await newWeekly(workspace, before);
    expect(weekly.bytes.equals(showBytes('the template show file'))).toBe(true);
    expect((weeklyTime(weekly.name) ?? '') > (taken.at(-1) ?? ''), `${weekly.name} is later than ${taken.at(-1)}`).toBe(true);
    expect(await snapshotFolder(workspace.showFolder)).toMatchObject(snapshot ?? {});
  });
});

describe('pnpm build-set, a show folder with no template show file', { timeout: 30_000 }, () => {
  it.each([
    { name: 'is not there', showFolder: async () => {} },
    {
      name: 'holds only show files of other names',
      showFolder: async (workspace: Workspace) => {
        await addShowFile(workspace, 'Church Sunday', '2026-10-18 2026-10-15 20-00-00', showBytes('a weekly show file made before'));
        await addShowFile(workspace, 'Church Sunday 2026-11-08', '2026-11-12 14-10-52', showBytes('the church show'));
        await addShowFile(workspace, 'Colour test recording', '2026-11-12 15-40-53', showBytes('a test show'));
      },
    },
  ])('builds the set, exit 0, says in one line after the set path that the lights step is not done and why, and leaves a show folder that $name as it was', async ({ showFolder }) => {
    const workspace = await createWorkspace();
    await showFolder(workspace);
    const before = await snapshotFolder(workspace.showFolder);

    const result = await runBuildSet(['grace', '--date', DATE, ...buildPaths(workspace)]);

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    expect(result.stdout).toBe(
      [
        '2026-10-18 Sunday',
        '1. This Is Amazing Grace  bar 1  98 BPM  4/4',
        setPath(workspace),
        `The lights step is not done: no template show file named "Church Sunday template" was found in ${join(workspace.dir, 'ETC')}.`,
        '',
      ].join('\n'),
    );
    expect(existsSync(setPath(workspace))).toBe(true);
    expect(await snapshotFolder(workspace.showFolder)).toEqual(before);
  });
});

describe('pnpm build-set, a weekly show file that cannot be made', { timeout: 30_000 }, () => {
  it('builds the set, prints its summary, then one line on stderr that names the show folder and the cause, exit 1, when the show folder is a file', async () => {
    const workspace = await createWorkspace();
    await writeFile(workspace.showFolder, 'a file where the show folder should be\n');

    const result = await runBuildSet(['grace', '--date', DATE, ...buildPaths(workspace)]);

    expect(result.code).toBe(1);
    expect(result.stdout).toBe(['2026-10-18 Sunday', '1. This Is Amazing Grace  bar 1  98 BPM  4/4', setPath(workspace), ''].join('\n'));
    expect(result.stderr).not.toMatch(/^\s+at /m);
    const problems = result.stderr.trimEnd().split('\n');
    expect(problems).toHaveLength(1);
    const start = `The set is built, but the weekly show file cannot be made in ${workspace.showFolder}: `;
    const end = '. The lights step is not done.';
    expect(problems[0]?.startsWith(start) && problems[0].endsWith(end), problems[0]).toBe(true);
    expect(problems[0]?.slice(start.length, -end.length)).toContain('ENOTDIR');
    expect(existsSync(setPath(workspace))).toBe(true);
    expect(await readFile(workspace.showFolder, 'utf8')).toBe('a file where the show folder should be\n');
  });

  it('still makes the weekly show file when the set manifest cannot be written, since the set is built', async () => {
    const workspace = await createWorkspace();
    await addTemplateShow(workspace, '2026-11-10 09-00-00', showBytes('the template show file'));
    const before = await showFiles(workspace);
    await writeFile(join(workspace.dir, 'a file'), 'not a folder\n');
    const manifest = join(workspace.dir, 'a file', 'set-manifest.json');

    const result = await runBuildSet(['grace', '--date', DATE, ...buildPaths(workspace), '--set-manifest', manifest]);

    expect(result.code).toBe(1);
    expect(result.stderr.trimEnd().split('\n')).toHaveLength(1);
    expect(result.stderr.startsWith(`The set is built, but the set manifest ${manifest} cannot be written: `), result.stderr).toBe(true);
    expect(result.stderr.endsWith(". The chart view still shows the last manifest's charts.\n"), result.stderr).toBe(true);
    const weekly = await newWeekly(workspace, before);
    expect(weekly.bytes.equals(showBytes('the template show file'))).toBe(true);
    expect(result.stdout.trimEnd().split('\n').slice(-3)).toEqual([setPath(workspace), `Weekly show file: ${join(workspace.showFolder, weekly.name)}`, `Open it in ETCnomad: File, Open; ${weekly.name}; OK.`]);
    expect(existsSync(setPath(workspace))).toBe(true);
  });
});

describe('the commands that make no weekly show file', { timeout: 30_000 }, () => {
  it.each([
    { name: 'a song name that matches no song folder', args: ['no such song', '--date', DATE], code: 1, problem: /^"no such song" matches no song folder/ },
    { name: 'a set folder that already exists, with no --replace', args: ['grace', '--date', DATE], code: 1, problem: /already exists\. Build with --replace / },
    { name: 'a --date that is no date, a usage error', args: ['grace', '--date', '2026-02-30'], code: 2, problem: /^--date must be a real date written YYYY-MM-DD, not 2026-02-30\.\n\nUsage:/ },
  ])('a build that stops on $name leaves the show folder as it was', async ({ args, code, problem }) => {
    const workspace = await createWorkspace();
    await mkdir(projectFolder(workspace), { recursive: true });
    await addTemplateShow(workspace, '2026-11-10 09-00-00', showBytes('the template show file'));
    const before = await snapshotFolder(workspace.showFolder);

    const result = await runBuildSet([...args, ...buildPaths(workspace)]);

    expect(result.stderr).toMatch(problem);
    expect(result.code).toBe(code);
    expect(result.stdout).toBe('');
    expect(await snapshotFolder(workspace.showFolder)).toEqual(before);
  });

  // The listings and the chart skeleton take no --show-folder, so each runs with HOME as the workspace and a template
  // show file in the default show folder under that home, Documents/ETC: a copy made there would show in the snapshot,
  // and none is ever made in the real one. The --plan forms read the recorded November 1 plan from the fake Planning
  // Center, with the token file in the workspace.
  it.each([
    { mode: '--list', args: ['--list'], first: 'rain  E  Fall Like Rain-Passion-E-70.00bpm' },
    { mode: '--plan --list', args: ['--plan', '--list', '--date', NOVEMBER_1], first: '2026-11-01 Sunday' },
    { mode: '--skeleton', args: ['--skeleton', 'grace'], first: '1. This Is Amazing Grace' },
    { mode: '--plan --skeleton', args: ['--plan', '--skeleton', '--date', NOVEMBER_1], first: '1. This Is Amazing Grace' },
  ])('$mode leaves the default show folder as it was, and writes nothing', async ({ args, first }) => {
    const workspace = await createWorkspace();
    // The fixture library has no Fall Like Rain; the plan's songs each need a folder to be listed without a problem.
    await copySongAs(workspace, GOODNESS, FALL_LIKE_RAIN);
    const home = { ...workspace, showFolder: join(workspace.dir, 'Documents/ETC') };
    await addTemplateShow(home, '2026-11-10 09-00-00', showBytes('the template show file'));
    const token = await tokenFile(workspace);
    const fake = await planningCenter();
    const showFolderBefore = await snapshotFolder(home.showFolder);
    expect(Object.keys(showFolderBefore ?? {})).toEqual(['Church Sunday template 2026-11-10 09-00-00.esf3d']);
    const before = await snapshotFolder(workspace.dir);

    const result = await runBuildSet([...args, '--library', workspace.library], { env: { HOME: workspace.dir, PCO_API_BASE: fake.base, PCO_ENV: token } });

    // The command ran, and printed what it lists.
    expect(result.code).toBe(0);
    expect(result.stdout.split('\n')[0]).toBe(first);
    expect(await snapshotFolder(home.showFolder)).toEqual(showFolderBefore);
    expect(await snapshotFolder(workspace.dir)).toEqual(before);
  });
});

describe('the build flags the other commands do not take', { timeout: 30_000 }, () => {
  // The listings and the chart skeleton read no show folder, write no set manifest and do no lights step, so none of the
  // three flags is theirs. test/set-builder-skeleton.test.ts and test/set-builder-command.test.ts hold their other flags.
  it.each(
    [
      { mode: '--list', args: ['--list'], takes: '--list takes only --library, --pads, --date, --replace and --output-root', flags: ['--show-folder', '--set-manifest', '--lights'] },
      {
        mode: '--plan --list',
        args: ['--plan', '--list'],
        takes: '--plan --list takes only --library, --pads, --template, --date, --service-type, --plan-id, --skip, --overlap, --pad, --gap, --replace and --output-root',
        flags: ['--show-folder', '--set-manifest', '--lights'],
      },
      { mode: '--skeleton', args: ['--skeleton', 'grace'], takes: '--skeleton takes only --library and --pads', flags: ['--show-folder', '--set-manifest', '--lights'] },
      {
        mode: '--plan --skeleton',
        args: ['--plan', '--skeleton'],
        takes: '--plan --skeleton takes only --library, --pads, --date, --service-type, --plan-id and --skip',
        flags: ['--show-folder', '--lights'],
      },
    ].flatMap(({ flags, ...mode }) => flags.map((flag) => ({ ...mode, flag }))),
  )('$flag is no flag of $mode, which stops on it with a usage message, exit 2, and writes no set manifest', async ({ args, takes, flag }) => {
    const workspace = await createWorkspace();
    const value = { '--show-folder': [workspace.showFolder], '--set-manifest': [workspace.setManifest] }[flag] ?? [];

    // HOME and the token file's path are in the workspace, though the command stops before it reads either.
    const result = await runBuildSet([...args, '--library', workspace.library, flag, ...value], { env: { HOME: workspace.dir, PCO_ENV: join(workspace.dir, 'pco.env') } });

    expect(result.code).toBe(2);
    expect(result.stdout).toBe('');
    expect(result.stderr.startsWith(`${takes}, not ${flag}.\n\nUsage:`), result.stderr).toBe(true);
    expect(existsSync(workspace.setManifest)).toBe(false);
  });
});

describe('the weekly show file open in an Eos on another computer', () => {
  const config = { templateShowName: 'Church Sunday template', weeklyShowNamePrefix: 'Church Sunday', songCueLabel: 'Song {n}', colourChannels: [1], saturation: 80 };
  const weekly = '/Users/playback/Documents/ETC/Church Sunday 2026-10-18 2026-10-16 08-30-00.esf3d';

  it.each([
    { name: 'its copy in another home folder', open: '/Users/foh/Documents/ETC/Church Sunday 2026-10-18 2026-10-16 08-30-00.esf3d', is: true },
    { name: 'its copy on Windows, in other capitals', open: 'C:\\ETC\\church sunday 2026-10-18 2026-10-16 08-30-00.esf3d', is: true },
    { name: 'a later save of it', open: '/Users/foh/Documents/ETC/Church Sunday 2026-10-18 2026-10-16 08-31-10.esf3d', is: true },
    { name: 'an older build of the same date', open: '/Users/foh/Documents/ETC/Church Sunday 2026-10-18 2026-10-15 20-00-00.esf3d', is: false },
    { name: "another Sunday's", open: '/Users/foh/Documents/ETC/Church Sunday 2026-10-25 2026-10-17 09-00-00.esf3d', is: false },
    { name: 'the template', open: '/Users/foh/Documents/ETC/Church Sunday template 2026-10-17 09-00-00.esf3d', is: false },
    { name: 'a show with no save time', open: '/Users/foh/Documents/ETC/Church Sunday 2026-10-18.esf3d', is: false },
  ])('is $is for $name', ({ open, is }) => {
    expect(isWeeklyShowElsewhere(open, weekly, { config, date: DATE })).toBe(is);
  });
});
