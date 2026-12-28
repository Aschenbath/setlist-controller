import { access, copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLANNING_CENTER_FIXTURES_2026_10_22, readFixtures, requestKey, startPlanningCenter, type PlanningCenter } from './planning-center-fake.ts';
import {
  addPad,
  addFallLikeRain,
  copySongAs,
  createWorkspace,
  FIXTURE_TEMPLATE,
  GOODNESS,
  GRACE,
  GREAT_ARE,
  libraryFile,
  noTemplateLine,
  setPath,
  snapshotFolder,
  type Workspace,
} from './set-builder-harness.ts';
import type { ScriptResult } from './package-script.ts';
import {
  addNote,
  CLIENT_ID,
  closeAfterEach,
  fakes,
  FALL_LIKE_RAIN,
  type ItemRecord,
  listPaths,
  NOVEMBER_1,
  NOVEMBER_1_ITEMS,
  paths,
  phase0Workspace,
  PHASE_0,
  PHASE_0_NOTES,
  planningCenter,
  planningCenterWith,
  recorded,
  type Replacement,
  run,
  SECRET,
  tokenFile,
  WELCOME_HOME,
  YES_AND_AMEN,
  YES_AND_AMEN_ITEM,
} from './planning-center-set.ts';

// `pnpm build-set --plan --list`, what the plan resolves to, with nothing written, and the tempo and meter warnings the
// list and the build's summary give when the plan and a song disagree. Every test points the command at the fake
// Planning Center by PCO_API_BASE and at a token file in its workspace by PCO_ENV, so none reaches the real API or reads
// the real token.

// The two warnings the Phase 0 plan gives in its workspace.
const PHASE_0_WARNINGS = [
  'Warning: song 1, "WELCOME HOME", is planned at 134 BPM, and its folder WELCOME HOME-Elevation Rhythm-F-98.00bpm is at 98 BPM.',
  'Warning: song 2, "Yes And Amen", is planned in 4/4, and its song starts in 6/8.',
];

closeAfterEach();

// The record in `records` with type `type` and id `id`.
function record(records: ItemRecord[] | undefined, type: string, id: string): ItemRecord {
  const found = records?.find((each) => each.type === type && each.id === id);
  if (found === undefined) throw new Error(`No ${type} ${id}`);
  return found;
}

// The arrangement order warnings a Phase 0 build gives: each recorded order names sections the fixture song its folder
// is made from has none of, each in a line of its own.
const notASection = (song: string, names: string[]) =>
  names.map((name) => `Warning: ${song}, has "${name}" in its Planning Center order, and no section of its song is named so, so it plays in file order with no planned loop, skip or jump.`);
const ORDER_WARNINGS = [
  ...notASection('song 1, "WELCOME HOME"', ['Pre Chorus', 'Verse 3', 'Interlude', 'Bridge 1', 'Bridge 2', 'Refrain']),
  ...notASection('song 2, "Yes And Amen"', ['Vamp', 'Tag', 'Instrumental']),
  ...notASection('song 3, "Fall Like Rain"', ['Pre Chorus', 'Outro']),
];

// A build's summary lines less its Order lines and its order warnings, which every Phase 0 build prints.
const withoutOrder = (stdout: string) => stdout.split('\n').filter((line) => !line.startsWith('   Order: ') && !ORDER_WARNINGS.includes(line));

// Each test here starts the build-set command, which a loaded CI runner can take past vitest's 5 s default, so every
// describe gives its tests 30 s, as the set-builder-lights test files do. A build that hangs still fails, at 30 s.
describe('pnpm build-set --plan, tempo and meter warnings in the summary', { timeout: 30_000 }, () => {
  it('warns that WELCOME HOME is planned at another BPM than its folder and Yes And Amen in another meter than its song, after the song lines, and builds, exit 0', async () => {
    const workspace = await phase0Workspace();
    const fake = await planningCenter();

    const result = await run(['--plan', '--date', PHASE_0, ...paths(workspace)], fake, await tokenFile(workspace));

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    expect(result.stdout.split('\n')).toEqual(
      [
        '2027-01-03 Sunday',
        '1. WELCOME HOME  bar 1  98 BPM  4/4  overlap',
        expect.stringMatching(/^ {3}Order: Intro, Verse 1, Verse 2, Pre Chorus, /),
        '2. Yes And Amen  bar 63  72 BPM  6/8  pad in E',
        expect.stringMatching(/^ {3}Order: Intro, Verse 1, Vamp, /),
        '3. Fall Like Rain  bar 164  63 BPM  4/4',
        expect.stringMatching(/^ {3}Order: Intro, Verse 1, Chorus, Verse 2, Pre Chorus, /),
        ...PHASE_0_WARNINGS,
        // Each recorded order names a section its fixture song has none of, so each song plays in file order.
        ...ORDER_WARNINGS,
        setPath(workspace, PHASE_0),
        noTemplateLine(workspace),
        '',
      ],
    );
  });
});

// A listing that wrote nothing and only read from Planning Center.
async function expectReadOnly(workspace: Workspace, fake: PlanningCenter) {
  expect(await snapshotFolder(workspace.outputRoot)).toBeUndefined();
  expect(fake.requests.length).toBeGreaterThan(0);
  expect(fake.requests.every(({ method }) => method === 'GET')).toBe(true);
}

// The Phase 0 listing's lines after its songs: the non-song items after Fall Like Rain.
const PHASE_0_ITEMS_AFTER = ['FaceTime: no effect', 'MC: no effect', 'Scripture Reading: no effect', 'Message: no effect', 'Prayer: no effect', 'Dismissal: no effect'];

// The recorded order of each song of the Phase 0 plan, as the listing prints it under the song.
const WELCOME_HOME_ORDER =
  '   Order: Intro, Verse 1, Verse 2, Pre Chorus, Chorus, Chorus, Verse 3, Pre Chorus, Chorus, Chorus, Interlude, Bridge 1, Bridge 2, Bridge 1, Bridge 2, Refrain, Chorus, Chorus, Interlude, Interlude, Bridge 2, Bridge 2, Bridge 2, Bridge 2, Refrain, Refrain, Ending';
const YES_AND_AMEN_ORDER =
  '   Order: Intro, Verse 1, Vamp, Chorus, Tag, Interlude, Verse 2, Vamp, Chorus, Tag, Chorus, Tag, Instrumental, Vamp, Bridge, Bridge, Chorus, Chorus, Tag, Tag, Ending';
const FALL_LIKE_RAIN_ORDER =
  '   Order: Intro, Verse 1, Chorus, Verse 2, Pre Chorus, Chorus, Chorus, Interlude, Bridge, Bridge, Chorus, Chorus, Bridge, Bridge, Chorus, Chorus, Outro, Ending';

// The whole Phase 0 listing, as it prints with no problem.
const PHASE_0_LISTING = [
  '2027-01-03 Sunday',
  `1. WELCOME HOME  F  ${WELCOME_HOME}  overlap, from the plan`,
  WELCOME_HOME_ORDER,
  `2. Yes And Amen  G  ${YES_AND_AMEN}  pad in E, from the plan`,
  YES_AND_AMEN_ORDER,
  'Prayer: a pad after song 2',
  `3. Fall Like Rain  E  ${FALL_LIKE_RAIN}`,
  FALL_LIKE_RAIN_ORDER,
  ...PHASE_0_ITEMS_AFTER,
  ...PHASE_0_WARNINGS,
  ...ORDER_WARNINGS,
  '',
].join('\n');

// The same listing when the build's checks find a problem, printed from the plan alone: the order lines and warnings are
// what a build says, and there is no build.
const PHASE_0_STOPPED = PHASE_0_LISTING.split('\n')
  .filter((line) => !line.startsWith('   ') && !ORDER_WARNINGS.includes(line))
  .join('\n');

// The whole Phase 0 listing, then `line`, the one about the set folder for the date, last.
function withExistingSet(line: string, listing = PHASE_0_LISTING): string {
  return `${listing}${line}\n`;
}

// A Phase 0 workspace whose listing prints in full, then `problem` on stderr, exit 1, writing nothing, and whose build
// stops on the same line, writing nothing.
async function expectListingAndBuildStop(workspace: Workspace, problem: string) {
  const fake = await planningCenter();
  const token = await tokenFile(workspace);

  const listed = await run(['--plan', '--list', '--date', PHASE_0, ...listPaths(workspace)], fake, token);

  expect(listed.stdout).toBe(PHASE_0_STOPPED);
  expect(listed.stderr).toBe(`${problem}\n`);
  expect(listed.code).toBe(1);
  await expectReadOnly(workspace, fake);

  const built = await run(['--plan', '--date', PHASE_0, ...paths(workspace)], fake, token);

  expect(built.stderr).toBe(`${problem}\n`);
  expect(built.code).toBe(1);
  expect(await snapshotFolder(workspace.outputRoot)).toBeUndefined();
}

describe('pnpm build-set --plan --list', { timeout: 30_000 }, () => {
  it('lists the Phase 0 plan: each song with its key, its folder and the transition after it with its source, the order lines a build prints under it, each non-song item from the first song on with what it means, then the warnings, exit 0, and writes nothing', async () => {
    const workspace = await phase0Workspace();
    const fake = await planningCenter();

    const result = await run(['--plan', '--list', '--date', PHASE_0, ...listPaths(workspace)], fake, await tokenFile(workspace));

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    expect(result.stdout).toBe(PHASE_0_LISTING);
    await expectReadOnly(workspace, fake);
  });

  it('names a transition flag as the source of the transition it gives, and says which plan item it replaces', async () => {
    const workspace = await phase0Workspace();
    await addPad(workspace, 'G', 120);
    const fake = await planningCenter();

    const result = await run(['--plan', '--list', '--pad', '1=G', '--gap', '2', '--pad', '3', '--date', PHASE_0, ...listPaths(workspace)], fake, await tokenFile(workspace));

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    expect(withoutOrder(result.stdout).slice(1, 5)).toEqual([
      `1. WELCOME HOME  F  ${WELCOME_HOME}  pad in G, from --pad 1=G`,
      `2. Yes And Amen  G  ${YES_AND_AMEN}  gap, from --gap 2`,
      'Prayer: a pad after song 2, which --gap 2 replaces',
      `3. Fall Like Rain  E  ${FALL_LIKE_RAIN}  pad in E, from --pad 3`,
    ]);
    await expectReadOnly(workspace, fake);
  });

  it('lists the November 1 plan with the default gap after each song but the last, and no warning', async () => {
    const workspace = await createWorkspace();
    await addFallLikeRain(workspace, FALL_LIKE_RAIN);
    const fake = await planningCenter();

    const result = await run(['--plan', '--list', '--date', NOVEMBER_1, ...listPaths(workspace)], fake, await tokenFile(workspace));

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    const lines = result.stdout.split('\n');
    expect(lines[0]).toBe('2026-11-01 Sunday');
    expect(lines.filter((line) => /^\d+\. /.test(line))).toEqual([
      `1. This Is Amazing Grace  D  ${GRACE}  gap, the default`,
      `2. Great Are You Lord  D  ${GREAT_ARE}  gap, the default`,
      `3. Fall Like Rain  E  ${FALL_LIKE_RAIN}`,
    ]);
    expect(result.stdout).not.toContain('Warning: ');
    await expectReadOnly(workspace, fake);
  });

  it('keeps the transition on the song\'s own line when the song has two folders in its key, the folder names on their own lines after it, exit 1', async () => {
    const workspace = await phase0Workspace();
    await copySongAs(workspace, GREAT_ARE, 'Yes And Amen-Live-G-72.00bpm');
    const fake = await planningCenter();

    const result = await run(['--plan', '--list', '--date', PHASE_0, ...listPaths(workspace)], fake, await tokenFile(workspace));

    expect(result.stderr).toBe('');
    expect(result.code).toBe(1);
    expect(result.stdout.split('\n').slice(1, 6)).toEqual([
      `1. WELCOME HOME  F  ${WELCOME_HOME}  overlap, from the plan`,
      `2. Yes And Amen  G  "Yes And Amen" in G has 2 song folders in ${workspace.library}; keep one:  pad in E, from the plan`,
      `  ${YES_AND_AMEN}`,
      '  Yes And Amen-Live-G-72.00bpm',
      'Prayer: a pad after song 2',
    ]);
    await expectReadOnly(workspace, fake);
  });

  it('prints the full listing, then a WAV missing from a song folder on stderr as the build gives it, exit 1, and writes nothing; the build stops on the same line', async () => {
    const workspace = await phase0Workspace();
    await rm(libraryFile(workspace, FALL_LIKE_RAIN, 'AG 3.wav'));

    await expectListingAndBuildStop(workspace, `${FALL_LIKE_RAIN}: MultiTracks/AG 3.wav is missing from the song folder.`);
  });

  it('checks the songs against the template --template names, and reports one with no PAD track under a planned pad', async () => {
    const workspace = await phase0Workspace();
    const template = join(workspace.dir, 'no-pad-track.als');
    await copyFile(FIXTURE_TEMPLATE, template);
    const fake = await planningCenter();

    const result = await run(['--plan', '--list', '--date', PHASE_0, ...listPaths(workspace), '--template', template], fake, await tokenFile(workspace));

    expect(result.stdout).toBe(PHASE_0_STOPPED);
    expect(result.stderr).toBe('The template has no single track named "PAD", which a pad plays on. Add an audio track named PAD outside every group.\n');
    expect(result.code).toBe(1);
    await expectReadOnly(workspace, fake);
  });

  it('reports a set folder for the date that already exists at the build\'s default output root after the warnings, exit 0', async () => {
    const workspace = await phase0Workspace();
    // HOME is the workspace, so the default output root, ~/Music/Ableton/Sets, is inside it.
    const folder = join(workspace.dir, 'Music/Ableton/Sets/2027-01-03 Sunday');
    await mkdir(folder, { recursive: true });
    const fake = await planningCenter();

    const result = await run(['--plan', '--list', '--date', PHASE_0, '--library', workspace.library], fake, await tokenFile(workspace), { HOME: workspace.dir });

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    expect(result.stdout).toBe(withExistingSet(`${folder} already exists. The build stops on it unless --replace "${folder}" replaces it.`));
  });

  // setlist-controller#230: a listing whose --replace names another set folder than the one its date and output root
  // point at stops as the build does, before the token is read or any request goes out.
  it('stops on a --replace naming the set folder for another date with a usage message, exit 2, and asks Planning Center nothing', async () => {
    const workspace = await phase0Workspace();
    const folder = join(workspace.outputRoot, '2027-01-03 Sunday');
    await mkdir(folder, { recursive: true });
    const fake = await planningCenter();

    const result = await run(['--plan', '--list', '--date', PHASE_0, ...listPaths(workspace), '--replace', join(workspace.outputRoot, '2027-01-10 Sunday')], fake, join(workspace.dir, 'no-token.env'));

    expect(result.code).toBe(2);
    expect(result.stdout).toBe('');
    expect(result.stderr.startsWith('--replace '), result.stderr).toBe(true);
    // The fix it names is the listing without --replace, with no --replace to copy (#230 review 1 finding 1).
    expect(result.stderr).toContain('Run --list, or --plan --list, without --replace: its last line names the set folder for the date when it already exists.\n\nUsage:');
    // The problem, before the usage text, which quotes `--replace "<folder>"` with a placeholder and names no folder.
    expect(result.stderr.split('\n\nUsage:')[0]).not.toContain('--replace "');
    expect(fake.requests).toEqual([]);
  });

  it.each([
    [
      'a song with no folder',
      async (workspace: Workspace) => {
        await rm(join(workspace.library, YES_AND_AMEN), { recursive: true });
      },
      undefined,
      `"Yes And Amen" has no song folder in`,
    ],
    [
      'a song change the plan gives both a "Prayer" and an "overlap" note',
      async () => {},
      async (): Promise<Replacement> => {
        const notes = await recorded(PHASE_0_NOTES);
        addNote(notes, YES_AND_AMEN_ITEM, '900000101', 'overlap');
        return { path: PHASE_0_NOTES, body: notes };
      },
      `\n2. Yes And Amen  G  ${YES_AND_AMEN}  The plan gives the song change after song 2, "Yes And Amen", both a "Prayer" item and an "overlap" note. Give each song change one transition.\n`,
    ],
  ])('keeps exit 1 and nothing on stderr for %s, with the line about the set folder for the date last', async (_case, change, replacement, problem) => {
    const workspace = await phase0Workspace();
    await change(workspace);
    const folder = join(workspace.outputRoot, '2027-01-03 Sunday');
    await mkdir(folder, { recursive: true });
    const fake = replacement === undefined ? await planningCenter() : await planningCenterWith(await replacement());

    const result = await run(['--plan', '--list', '--date', PHASE_0, ...listPaths(workspace)], fake, await tokenFile(workspace));

    expect(result.stderr).toBe('');
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(problem);
    expect(result.stdout.endsWith(`\n${folder} already exists. The build stops on it unless --replace "${folder}" replaces it.\n`), result.stdout).toBe(true);
  });

  it('keeps exit 1 and the build\'s problem on stderr for a WAV missing from a song folder, with the line about the set folder for the date last on stdout', async () => {
    const workspace = await phase0Workspace();
    await rm(libraryFile(workspace, FALL_LIKE_RAIN, 'AG 3.wav'));
    const folder = join(workspace.outputRoot, '2027-01-03 Sunday');
    await mkdir(folder, { recursive: true });
    const fake = await planningCenter();

    const result = await run(['--plan', '--list', '--date', PHASE_0, ...listPaths(workspace)], fake, await tokenFile(workspace));

    expect(result.stdout).toBe(withExistingSet(`${folder} already exists. The build stops on it unless --replace "${folder}" replaces it.`, PHASE_0_STOPPED));
    expect(result.stderr).toBe(`${FALL_LIKE_RAIN}: MultiTracks/AG 3.wav is missing from the song folder.\n`);
    expect(result.code).toBe(1);
  });

  it('lists with --replace, then builds with the same --output-root and --replace, which replaces the set folder for the date, exit 0', async () => {
    const workspace = await phase0Workspace();
    const folder = join(workspace.outputRoot, '2027-01-03 Sunday');
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, 'built before.txt'), 'the set built before\n');
    const fake = await planningCenter();
    const token = await tokenFile(workspace);

    const listed = await run(['--plan', '--list', '--date', PHASE_0, ...listPaths(workspace), '--replace', folder], fake, token);

    expect(listed.stderr).toBe('');
    expect(listed.code).toBe(0);
    expect(listed.stdout).toBe(withExistingSet(`${folder} already exists, and --replace replaces it.`));

    const built = await run(['--plan', '--date', PHASE_0, ...paths(workspace), '--replace', folder], fake, token);

    expect(built.stderr).toBe('');
    expect(built.code).toBe(0);
    await access(setPath(workspace, PHASE_0));
    await expect(access(join(folder, 'built before.txt'))).rejects.toThrow();
  });

  it.each([
    [['grace'], '--plan takes the songs from the plan, not "grace".'],
    [['--date', '2027-02-30'], '--date must be a real date written YYYY-MM-DD, not 2027-02-30.'],
    [['--plan-id='], "--plan-id names no plan. Give it the plan's id: --plan-id <id>."],
    [['--plan-id', ' '], "--plan-id names no plan. Give it the plan's id: --plan-id <id>."],
  ])('stops on %j with a usage message, exit 2, and asks Planning Center nothing', async (args, problem) => {
    const workspace = await phase0Workspace();
    const fake = await planningCenter();

    const result = await run(['--plan', '--list', ...args, '--library', workspace.library], fake, await tokenFile(workspace));

    expect(result.code).toBe(2);
    expect(result.stdout).toBe('');
    expect(result.stderr.startsWith(`${problem}\n\nUsage:`), result.stderr).toBe(true);
    expect(fake.requests).toEqual([]);
  });

  it('prints a library it cannot read alone, exit 1, with nothing listed', async () => {
    const workspace = await createWorkspace();
    const fake = await planningCenter();
    const missing = join(workspace.dir, 'no-library');

    const result = await run(['--plan', '--list', '--date', NOVEMBER_1, '--library', missing, '--output-root', workspace.outputRoot], fake, await tokenFile(workspace));

    expect(result.code).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr.trim().split('\n')).toHaveLength(1);
    expect(result.stderr).toContain(missing);
  });
});

// What each song's arrangement order gives, printed before a build as the build prints it after (setlist-controller#152,
// setlist-controller#184). The November 1 plan in a workspace whose Fall Like Rain has the sections its order names.
describe('pnpm build-set --plan --list, each song\'s order, loops, skips and jumps', { timeout: 30_000 }, () => {
  const FALL_LIKE_RAIN_ARRANGEMENT = '36302201';
  const GRACE_ARRANGEMENT = '27680774';

  // The lines a listing or a summary prints under its songs, each after its song's number, and the order warnings.
  function orderPart(stdout: string): string[] {
    let song = '';
    return stdout.split('\n').flatMap((line) => {
      song = /^\d+\. /.exec(line)?.[0] ?? song;
      if (line.startsWith('   ')) return [`${song}${line.trim()}`];
      return /^Warning: .*(Planning Center order|the note "loop )/.test(line) ? [line] : [];
    });
  }

  // The listing's order part and the build's, with those flags, for the plan with those sequences.
  async function listedAndBuilt(sequences: Record<string, string[]>, flags: string[] = []) {
    const workspace = await createWorkspace();
    await addFallLikeRain(workspace, FALL_LIKE_RAIN);
    const items = await recorded(NOVEMBER_1_ITEMS);
    for (const [arrangement, sequence] of Object.entries(sequences)) record(items.included, 'Arrangement', arrangement).attributes.sequence = sequence;
    const fake = await planningCenterWith({ path: NOVEMBER_1_ITEMS, body: items });
    const token = await tokenFile(workspace);
    const listed = await run(['--plan', '--list', '--date', NOVEMBER_1, ...flags, ...listPaths(workspace), '--template', workspace.template], fake, token);
    await expectReadOnly(workspace, fake);
    const built = await run(['--plan', '--date', NOVEMBER_1, ...flags, ...paths(workspace)], fake, token);
    expect([listed.stderr, listed.code, built.stderr, built.code]).toEqual(['', 0, '', 0]);
    return { listed: orderPart(listed.stdout), built: orderPart(built.stdout) };
  }

  it('prints the recorded plan\'s orders, loops and skips under each song, word for word as the build does', async () => {
    const { listed, built } = await listedAndBuilt({});

    expect(listed).toEqual([
      '1. Order: Intro, Verse 1, Chorus, Intro, Verse 2, Chorus, Bridge, Bridge, Chorus, Outro, Ending',
      '2. Order: Intro, Verse 1, Chorus, Interlude, Verse 2, Chorus, Chorus, Breakdown, Bridge, Bridge, Bridge, Chorus, Chorus, Outro, Ending',
      '2. Loops: Chorus@2 +LOOP:2, Bridge@2 +LOOP:2, Chorus@3 +LOOP:2',
      '2. Skips: Pre Chorus@1, Pre Chorus@2, Outro@2',
      `3. ${FALL_LIKE_RAIN_ORDER.trim()}`,
      '3. Loops: Chorus@2 +LOOP:2, Bridge@1 +LOOP:2, Chorus@3 +LOOP:2, Bridge@2 +LOOP:2, Chorus@4 +LOOP:2',
    ]);
    expect(built).toEqual(listed);
  });

  it('prints a planned jump, a song with no order, and each order warning as the build does', async () => {
    const back = ['Intro', 'Verse 1', 'Chorus', 'Intro', 'Verse 2', 'Chorus', 'Bridge', 'Bridge', 'Chorus', 'Bridge', 'Chorus', 'Outro', 'Ending'];
    const jump = await listedAndBuilt({ [GRACE_ARRANGEMENT]: back, [FALL_LIKE_RAIN_ARRANGEMENT]: [] });

    expect(jump.listed).toContain('1. Jumps: Chorus@3 >>> Bridge@2');
    expect(jump.listed.at(-1)).toBe('3. Order: none in Planning Center, so the song plays in file order');
    expect(jump.built).toEqual(jump.listed);

    const wrong = await listedAndBuilt({ [GRACE_ARRANGEMENT]: back.slice(0, 10), [FALL_LIKE_RAIN_ARRANGEMENT]: ['Intro', 'Refrain', 'Chorus', 'Tag 2'] });

    expect(wrong.listed.filter((line) => line.startsWith('Warning: '))).toEqual([
      'Warning: song 1, "This Is Amazing Grace", has "Bridge" in its Planning Center order where its locators cannot follow it, so it plays in file order with no skip or jump.',
      ...notASection('song 3, "Fall Like Rain"', ['Refrain', 'Tag 2']),
    ]);
    expect(wrong.built).toEqual(wrong.listed);
  });

  it('leaves out of the lines what an overlap drops, and numbers the songs as the plan does past a skipped one, as the build does', async () => {
    const { listed, built } = await listedAndBuilt({ [GRACE_ARRANGEMENT]: ['Intro', 'Verse 1', 'Chorus', 'Intro', 'Verse 2', 'Chorus', 'Bridge', 'Bridge', 'Chorus', 'Outro'] }, ['--skip', '2', '--overlap', '1']);

    // The order leaves out the Ending, which the overlap drops too, so it is no skip of the set.
    expect(listed).toEqual([
      '1. Order: Intro, Verse 1, Chorus, Intro, Verse 2, Chorus, Bridge, Bridge, Chorus, Outro',
      `3. ${FALL_LIKE_RAIN_ORDER.trim()}`,
      '3. Loops: Chorus@2 +LOOP:2, Bridge@1 +LOOP:2, Chorus@3 +LOOP:2, Bridge@2 +LOOP:2, Chorus@4 +LOOP:2',
    ]);
    expect(built).toEqual(listed);
  });
});

// The recording of 2026-10-22 (#168): the Phase 0 plan with three songs Nick added after Dismissal, to record how
// Planning Center writes the forms the reader had guessed at. Build My Life with the key change G-A (its Key starts in G
// and ends in A), Holy Spirit in E with no BPM and no meter on its arrangement (null), and Oh How I Need You (Find You) in
// A with a BPM of 0 and a meter of 2/4 on its arrangement.
const BUILD_MY_LIFE = 'Build My Life-Passion-G-70.00bpm';
const HOLY_SPIRIT = 'Holy Spirit-Jesus Culture-E-66.00bpm';
const OH_HOW = 'Oh How I Need You (Find You)-All Sons & Daughters-A-68.00bpm';

// The Phase 0 recording with the files of the 2026-10-22 one in place of theirs, by request path, so only these tests see
// the three songs and the Phase 0 listing stays as it was recorded.
async function planningCenter20261022(): Promise<PlanningCenter> {
  const answers = new Map((await readFixtures()).map((fixture) => [requestKey(fixture.path), fixture]));
  for (const fixture of await readFixtures(PLANNING_CENTER_FIXTURES_2026_10_22)) answers.set(requestKey(fixture.path), fixture);
  const fake = await startPlanningCenter({ clientId: CLIENT_ID, secret: SECRET, fixtures: [...answers.values()] });
  fakes.push(fake);
  return fake;
}

// The Phase 0 workspace with a folder for each of the three songs in the key the plan gives it. Build My Life's folder
// is at the plan's 70 BPM. Holy Spirit's and Oh How I Need You's are at a BPM the plan does not give, so a warning about
// either would come from the plan's null or 0. Holy Spirit's song starts in 6/8, so a null meter read as 4/4 would warn,
// and the other two start in 4/4.
async function workspace20261022(): Promise<Workspace> {
  const workspace = await phase0Workspace();
  await copySongAs(workspace, GOODNESS, BUILD_MY_LIFE);
  await copySongAs(workspace, GREAT_ARE, HOLY_SPIRIT);
  await copySongAs(workspace, GRACE, OH_HOW);
  return workspace;
}

// The listing of the 2026-10-22 recording's plan, in its workspace.
async function list20261022(): Promise<ScriptResult> {
  const workspace = await workspace20261022();
  const fake = await planningCenter20261022();
  const result = await run(['--plan', '--list', '--date', PHASE_0, ...listPaths(workspace)], fake, await tokenFile(workspace));
  await expectReadOnly(workspace, fake);
  return result;
}

const warnings = (stdout: string) => stdout.split('\n').filter((line) => line.startsWith('Warning: '));

describe('pnpm build-set --plan --list, the forms recorded from the real Planning Center on 2026-10-22', { timeout: 30_000 }, () => {
  it('reads the key change Planning Center writes as G-A as G, the key the song starts in, and finds its G folder; gives no BPM or meter warning for an arrangement whose BPM and meter it sends as null; and for a BPM it sends as 0 and a meter of 2/4 warns on the meter alone', async () => {
    const result = await list20261022();

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    expect(result.stdout.split('\n')).toContain(`4. Build My Life  G  ${BUILD_MY_LIFE}  gap, the default`);
    expect(result.stdout.split('\n')).toContain(`5. Holy Spirit  E  ${HOLY_SPIRIT}  gap, the default`);
    expect(warnings(result.stdout).filter((line) => line.includes('"Holy Spirit"'))).toEqual([]);
    expect(result.stdout.split('\n')).toContain(`6. Oh How I Need You (Find You)  A  ${OH_HOW}`);
    expect(warnings(result.stdout).filter((line) => line.includes('"Oh How I Need You (Find You)"'))).toEqual([
      'Warning: song 6, "Oh How I Need You (Find You)", is planned in 2/4, and its song starts in 4/4.',
    ]);
  });
});

// --skip <n> leaves plan song n out of the set (setlist-controller#31). The listing keeps its line, with its plan number,
// so the numbers the other flags take stay in view.
describe('pnpm build-set --plan --list --skip', { timeout: 30_000 }, () => {
  it('lists a skipped song with its number and key and no folder, gives it no warning, and reads the "Prayer" after it as no pad, exit 0', async () => {
    const workspace = await phase0Workspace();
    const fake = await planningCenter();

    const result = await run(['--plan', '--list', '--skip', '2', '--date', PHASE_0, ...listPaths(workspace)], fake, await tokenFile(workspace));

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    expect(result.stdout).toBe(
      [
        '2027-01-03 Sunday',
        `1. WELCOME HOME  F  ${WELCOME_HOME}  overlap, from the plan`,
        WELCOME_HOME_ORDER,
        '2. Yes And Amen  G  skipped, from --skip 2',
        'Prayer: no effect',
        `3. Fall Like Rain  E  ${FALL_LIKE_RAIN}`,
        FALL_LIKE_RAIN_ORDER,
        ...PHASE_0_ITEMS_AFTER,
        PHASE_0_WARNINGS[0],
        ...ORDER_WARNINGS.filter((line) => !line.includes('"Yes And Amen"')),
        '',
      ].join('\n'),
    );
    await expectReadOnly(workspace, fake);
  });

  it('makes the last song not skipped the last song: the "Prayer" after it is a pad in its own key, and the song after it is skipped', async () => {
    const workspace = await phase0Workspace();
    const fake = await planningCenter();

    const result = await run(['--plan', '--list', '--skip', '3', '--date', PHASE_0, ...listPaths(workspace)], fake, await tokenFile(workspace));

    expect(result.stdout.split('\n').slice(1, 5)).toEqual([
      `1. WELCOME HOME  F  ${WELCOME_HOME}  overlap, from the plan`,
      `2. Yes And Amen  G  ${YES_AND_AMEN}  pad in G, from the plan`,
      'Prayer: a pad after song 2',
      '3. Fall Like Rain  E  skipped, from --skip 3',
    ]);
  });

  it("numbers the build's own problems as the plan does, so a pad problem names the song --pad names", async () => {
    const workspace = await phase0Workspace();
    const fake = await planningCenter();

    const result = await run(['--plan', '--list', '--skip', '1', '--pad', '3=C', '--date', PHASE_0, ...listPaths(workspace)], fake, await tokenFile(workspace));

    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(/^The pad after song 3 is in C, /);
  });

  it('names --skip as the fix for a plan song with no song folder, and lists the plan with it, exit 0', async () => {
    const workspace = await phase0Workspace();
    await rm(join(workspace.library, YES_AND_AMEN), { recursive: true });
    const fake = await planningCenter();

    const stopped = await run(['--plan', '--list', '--date', PHASE_0, ...listPaths(workspace)], fake, await tokenFile(workspace));

    expect(stopped.code).toBe(1);
    expect(stopped.stdout.split('\n')[2]).toBe(
      `2. Yes And Amen  G  "Yes And Amen" has no song folder in ${workspace.library}. To leave it out of the set, give --skip 2.  pad in E, from the plan`,
    );

    const skipped = await run(['--plan', '--list', '--skip', '2', '--date', PHASE_0, ...listPaths(workspace)], fake, await tokenFile(workspace));

    expect(skipped.stderr).toBe('');
    expect(skipped.code).toBe(0);
    expect(withoutOrder(skipped.stdout)[2]).toBe('2. Yes And Amen  G  skipped, from --skip 2');
  });
});
