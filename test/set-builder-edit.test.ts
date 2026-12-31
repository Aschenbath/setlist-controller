import { existsSync } from 'node:fs';
import { chmod, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseSet } from '../src/server/set-parser.ts';
import { buildSet } from '../src/set-builder/build-set.ts';
import { editSet } from '../src/set-builder/edit-set.ts';
import { recipePath } from '../src/set-builder/recipe.ts';
import { madeUpChart, readFixtures, startPlanningCenter, type PlanningCenter } from './planning-center-fake.ts';
import { addPad, addPadTrack, arrangementClips, copySongAs, createWorkspace, DATE, element, elements, GOODNESS, GRACE, GREAT_ARE, locatorList, projectFolder, readSet, readStemMap, REPO_ROOT, runBuildSet, setPath, singleTrack, slots, stemOf, trackName, TRUST, value } from './set-builder-harness.ts';
import { buildPaths, closeAfterEach, fakes, mutateAlsXml, readManifestJson, readRecipeJson, renameLocator, run } from './set-builder-edit-harness.ts';

// `pnpm build-set edit` (test/set-builder-edit-harness.ts): the recipe a build saves, --swap, --add and --drop, and what
// an edit keeps of the set as Live has it.

closeAfterEach();

// Adds a copy of the locator named `from`, named `to` at `time`.
function addLocator(xml: string, from: string, to: string, time: number): string {
  const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return xml.replace(new RegExp(`<Locator Id="\\d+">(?:(?!</Locator>)[\\s\\S])*?<Name Value="${escaped}" />[\\s\\S]*?</Locator>`), (block) =>
    `${block}${block.replace(/<Locator Id="\d+">/, '<Locator Id="999">').replace(/<Time Value="[^"]*" \/>/, `<Time Value="${time}" />`).replace(`<Name Value="${from}" />`, `<Name Value="${to}" />`)}`,
  );
}

// Sets the mixer Volume Manual value on the first track (GroupTrack or AudioTrack) with EffectiveName `name`.
function setTrackMixerVolume(xml: string, name: string, volume: string): string {
  const pattern = new RegExp(`(<(?:GroupTrack|AudioTrack) [^>]*>[\\s\\S]*?<EffectiveName Value="${name}" />[\\s\\S]*?<Mixer>[\\s\\S]*?<Volume>[\\s\\S]*?<Manual Value=")[^"]*(")`);
  return xml.replace(pattern, `$1${volume}$2`);
}

// Sets the MainTrack mixer Volume Manual value.
function setMainTrackVolume(xml: string, volume: string): string {
  return xml.replace(/(<MainTrack [^>]*>[\s\S]*?<Mixer>[\s\S]*?<Volume>[\s\S]*?<Manual Value=")[^"]*(")/, `$1${volume}$2`);
}

// Sets SampleVolume on the first AudioClip whose RelativePath equals `relativePath`.
function setClipSampleVolume(xml: string, relativePath: string, volume: string): string {
  const escaped = relativePath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(<AudioClip [^>]*>(?:(?!</AudioClip>)[\\s\\S])*?<RelativePath Value="${escaped}" />(?:(?!</AudioClip>)[\\s\\S])*?<SampleVolume Value=")[^"]*(")`);
  return xml.replace(pattern, `$1${volume}$2`);
}

function mixerVolume(root: Awaited<ReturnType<typeof readSet>>, trackTitle: string): string {
  const track = elements(element(root, 'LiveSet', 'Tracks')).find((candidate) => trackName(candidate) === trackTitle);
  if (!track) throw new Error(`No track named ${trackTitle}`);
  return value(track, 'DeviceChain', 'Mixer', 'Volume', 'Manual');
}

function mainTrackVolume(root: Awaited<ReturnType<typeof readSet>>): string {
  return value(root, 'LiveSet', 'MainTrack', 'DeviceChain', 'Mixer', 'Volume', 'Manual');
}

// Each test here starts the build-set command, which a loaded CI runner can take past vitest's 5 s default, so every
// describe gives its tests 30 s, as the set-builder-lights test files do. A build that hangs still fails, at 30 s.
describe('set-recipe.json generation', { timeout: 30_000 }, () => {
  it('saves a valid set-recipe.json beside the built .als for programmatic buildSet calls', async () => {
    const workspace = await createWorkspace();
    const stemMap = await readStemMap();

    const result = await buildSet({
      library: workspace.library,
      template: workspace.template,
      stemMap,
      songs: ['grace', 'goodness'],
      date: DATE,
      outputRoot: workspace.outputRoot,
      transitions: { 1: { type: 'overlap' } },
    });

    expect(result.ok).toBe(true);
    const folder = projectFolder(workspace);
    expect(existsSync(recipePath(folder))).toBe(true);
    const recipe = await readRecipeJson(folder);
    expect(recipe).toEqual({
      version: 1,
      date: DATE,
      library: workspace.library,
      template: workspace.template,
      outputRoot: workspace.outputRoot,
      stemMap,
      songs: [
        { folder: GRACE, title: 'This Is Amazing Grace', start: 0 },
        { folder: GOODNESS, title: 'Goodness of God', start: 248 },
      ],
      transitions: { 1: { type: 'overlap' } },
    });
  });

  it('saves set-recipe.json on CLI builds with paths, resolved songs, transitions, and manifest path', async () => {
    const workspace = await createWorkspace();
    await addPadTrack(workspace);
    await addPad(workspace, 'A', 120);

    const built = await runBuildSet(['grace', 'goodness', '--pad', '1', '--date', DATE, ...buildPaths(workspace)]);

    expect(built.stderr).toBe('');
    expect(built.code).toBe(0);
    const recipe = await readRecipeJson(projectFolder(workspace));
    expect(recipe.version).toBe(1);
    expect(recipe.date).toBe(DATE);
    expect(recipe.library).toBe(workspace.library);
    expect(recipe.template).toBe(workspace.template);
    expect(recipe.outputRoot).toBe(workspace.outputRoot);
    expect(recipe.setManifest).toBe(workspace.setManifest);
    expect(recipe.showFolder).toBe(workspace.showFolder);
    expect(recipe.stemMapPath).toBe(join(REPO_ROOT, 'config/stem-map.json'));
    expect(recipe.songs.map(({ folder, title }) => ({ folder, title }))).toEqual([
      { folder: GRACE, title: 'This Is Amazing Grace' },
      { folder: GOODNESS, title: 'Goodness of God' },
    ]);
    expect(recipe.songs[0]?.start).toBe(0);
    expect(recipe.songs[1]?.start).toBeGreaterThan(0);
    expect(recipe.transitions).toEqual({ 1: { type: 'pad' } });
  });

  it('saves plan settings and per-song charts in set-recipe.json on --plan builds and preserves untouched charts across offline edit', async () => {
    const workspace = await createWorkspace();
    const PHASE_0 = '2027-01-03';
    const WELCOME_HOME = 'WELCOME HOME-Elevation Rhythm-F-98.00bpm';
    const YES_AND_AMEN = 'Yes And Amen-Jesus Culture-G-72.00bpm';
    const FALL_LIKE_RAIN = 'Fall Like Rain-Passion-E-70.00bpm';
    await copySongAs(workspace, GRACE, WELCOME_HOME);
    await copySongAs(workspace, GREAT_ARE, YES_AND_AMEN);
    await copySongAs(workspace, GOODNESS, FALL_LIKE_RAIN);
    await addPadTrack(workspace);
    await addPad(workspace, 'E', 120);

    const tokenFile = join(workspace.dir, 'pco.env');
    await writeFile(tokenFile, `PCO_CLIENT_ID=fake-id\nPCO_SECRET='fake-secret'\n`);
    await chmod(tokenFile, 0o600);
    const fake: PlanningCenter = await startPlanningCenter({ clientId: 'fake-id', secret: 'fake-secret', fixtures: await readFixtures() });
    fakes.push(fake);

    const built = await run(
      ['--plan', '--date', PHASE_0, ...buildPaths(workspace)],
      { PCO_API_BASE: fake.base, PCO_ENV: tokenFile },
    );
    expect(built.stderr).toBe('');
    expect(built.code).toBe(0);

    const folder = projectFolder(workspace, PHASE_0);
    const recipe = await readRecipeJson(folder);
    expect(recipe.plan).toEqual({ serviceType: 'Service' });
    expect(recipe.songs).toHaveLength(3);
    expect(recipe.songs[0]?.chartText).toBe(madeUpChart('36313264').chord_chart);
    expect(recipe.songs[1]?.chartText).toBe(madeUpChart('21716143').chord_chart);
    expect(recipe.songs[2]?.chartText).toBe(madeUpChart('36302201').chord_chart);

    // Close Planning Center completely to prove edit works offline and preserves untouched charts.
    fakes.pop();
    await fake.close();

    // Swap song 2 (Yes And Amen -> Goodness of God, which fits the 4-VOX template after WELCOME HOME's overlap).
    const edited = await run(['edit', folder, '--swap', '2', 'goodness']);
    expect(edited.stderr).toBe('');
    expect(edited.code).toBe(0);

    const manifest = await readManifestJson(workspace.setManifest);
    expect(manifest.songs).toEqual([
      {
        title: 'WELCOME HOME',
        stemsKey: 'F',
        meter: '4/4',
        chartKey: madeUpChart('36313264').chord_chart_key,
        chartText: madeUpChart('36313264').chord_chart,
      },
      {
        title: 'Goodness of God',
        stemsKey: 'A',
        meter: '4/4',
      },
      {
        title: 'Fall Like Rain',
        stemsKey: 'E',
        meter: '4/4',
        chartKey: madeUpChart('36302201').chord_chart_key,
        chartText: madeUpChart('36302201').chord_chart,
      },
    ]);
  }, 20_000);
});

describe('build-set edit (--swap, --add, --drop)', { timeout: 30_000 }, () => {
  it('swaps a song by position or name, updates audio, pad key, manifest, and recipe', async () => {
    const workspace = await createWorkspace();
    await addPadTrack(workspace);
    await addPad(workspace, 'A', 120);
    await addPad(workspace, 'D', 120);

    // Build: 1. Grace (D) --pad 1--> 2. Trust (A) --gap--> 3. Goodness (A)
    const built = await run(['grace', 'trust', 'goodness', '--pad', '1', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.stderr).toBe('');
    expect(built.code).toBe(0);
    expect(existsSync(join(projectFolder(workspace), 'Songs/_pads/A.wav'))).toBe(true);
    expect(existsSync(join(projectFolder(workspace), 'Songs/_pads/D.wav'))).toBe(false);

    // Swap song 2 ("trust") -> "great are" (in D). Pad after song 1 should automatically follow to D.wav!
    const swapped = await run(['edit', '--date', DATE, '--output-root', workspace.outputRoot, '--swap', 'trust', 'great are']);
    expect(swapped.stderr).toBe('');
    expect(swapped.code).toBe(0);
    expect(swapped.stdout).toContain('1. This Is Amazing Grace');
    expect(swapped.stdout).toContain('pad in D');
    expect(swapped.stdout).not.toContain('keeps its own key');
    expect(swapped.stdout).toContain('2. Great Are You Lord');
    expect(swapped.stdout).toContain('3. Goodness of God');

    const folder = projectFolder(workspace);
    expect((await readdir(join(folder, 'Songs'))).toSorted()).toEqual(['Goodness of God', 'Great Are You Lord', 'This Is Amazing Grace', '_pads']);
    expect(existsSync(join(folder, 'Songs/_pads/D.wav'))).toBe(true);
    expect(existsSync(join(folder, 'Songs/_pads/A.wav'))).toBe(false);

    const root = await readSet(setPath(workspace));
    const parsed = parseSet(locatorList(root));
    expect(parsed.warnings).toEqual([]);
    expect(parsed.songs.map((song) => song.title)).toEqual(['This Is Amazing Grace', 'Great Are You Lord', 'Goodness of God']);

    const manifest = await readManifestJson(workspace.setManifest);
    expect(manifest.songs.map(({ title, stemsKey, meter }) => ({ title, stemsKey, meter }))).toEqual([
      { title: 'This Is Amazing Grace', stemsKey: 'D', meter: '4/4' },
      { title: 'Great Are You Lord', stemsKey: 'D', meter: '6/8' },
      { title: 'Goodness of God', stemsKey: 'A', meter: '4/4' },
    ]);

    const recipe = await readRecipeJson(folder);
    expect(recipe.songs.map((song) => song.folder)).toEqual([GRACE, GREAT_ARE, GOODNESS]);
    expect(recipe.transitions).toEqual({ 1: { type: 'pad' } });
  }, 20_000);

  it('adds a song at the end or at --at <pos>, shifting transitions cleanly', async () => {
    const workspace = await createWorkspace();
    const built = await run(['grace', 'goodness', '--overlap', '1', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.stderr).toBe('');
    expect(built.code).toBe(0);

    // Insert Trust In God at position 1: Grace becomes #2 and keeps its overlap into Goodness (#3).
    const inserted = await run(['edit', projectFolder(workspace), '--add', 'trust', '--at', '1']);
    expect(inserted.stderr).toBe('');
    expect(inserted.code).toBe(0);
    expect(inserted.stdout.split('\n').slice(1, 4)).toEqual([
      '1. Trust In God  bar 1  74 BPM  6/8  gap',
      '2. This Is Amazing Grace  bar 113  98 BPM  4/4  overlap',
      '3. Goodness of God  bar 175  63 BPM  4/4',
    ]);

    // Append Great Are You Lord at the end (no --at).
    const appended = await run(['edit', setPath(workspace), '--add', 'great are']);
    expect(appended.stderr).toBe('');
    expect(appended.code).toBe(0);

    const recipe = await readRecipeJson(projectFolder(workspace));
    expect(recipe.songs.map((song) => song.folder)).toEqual([TRUST, GRACE, GOODNESS, GREAT_ARE]);
    expect(recipe.transitions).toEqual({ 2: { type: 'overlap' } });

    const manifest = await readManifestJson(workspace.setManifest);
    expect(manifest.songs.map((song) => song.title)).toEqual(['Trust In God', 'This Is Amazing Grace', 'Goodness of God', 'Great Are You Lord']);
  }, 20_000);

  it('an edit that changes the song after an explicit-key pad says the pad keeps its key', async () => {
    const workspace = await createWorkspace();
    await addPadTrack(workspace);
    await addPad(workspace, 'A', 120);
    await addPad(workspace, 'D', 120);
    const built = await run(['goodness', 'trust', 'grace', '--pad', '1=A', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);
    const folder = projectFolder(workspace);
    const steps: { args: string[]; warning: string }[] = [
      { args: ['--swap', '2', 'great are'], warning: 'The pad after song 1 keeps its own key, A, and now leads into Great Are You Lord.' },
      { args: ['--add', 'trust', '--at', '2'], warning: 'The pad after song 1 keeps its own key, A, and now leads into Trust In God.' },
      { args: ['--drop', '2'], warning: 'The pad after song 1 keeps its own key, A, and now leads into Great Are You Lord.' },
      { args: ['--drop', '2'], warning: 'The pad after song 1 keeps its own key, A, and now leads into This Is Amazing Grace.' },
      { args: ['--drop', '2'], warning: 'The pad after song 1 keeps its own key, A, and now ends the set.' },
    ];

    for (const { args, warning } of steps) {
      const edited = await run(['edit', folder, ...args]);
      expect(edited.stderr, args.join(' ')).toBe('');
      expect(edited.code, args.join(' ')).toBe(0);
      expect(edited.stdout.split('\n'), args.join(' ')).toContain(warning);
      expect((await readRecipeJson(folder)).transitions, args.join(' ')).toEqual({ 1: { type: 'pad', key: 'A' } });
    }
  }, 30_000);

  it('swapping the last song before an explicit-key pad that ends the set says the pad keeps its key', async () => {
    const workspace = await createWorkspace();
    await addPadTrack(workspace);
    await addPad(workspace, 'A', 120);
    const built = await run(['goodness', 'trust', '--pad', '2=A', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);
    const folder = projectFolder(workspace);

    const swapped = await run(['edit', folder, '--swap', '2', 'great are']);

    expect(swapped.stderr).toBe('');
    expect(swapped.code).toBe(0);
    expect(swapped.stdout.split('\n')).toContain('The pad after song 2 keeps its own key, A, and now follows Great Are You Lord.');
    expect((await readRecipeJson(folder)).transitions).toEqual({ 2: { type: 'pad', key: 'A' } });
  }, 20_000);

  it('drops a song by position or name, removes its audio, and drops a dangling overlap if the last song is dropped', async () => {
    const workspace = await createWorkspace();
    const built = await run(['grace', 'great are', 'goodness', '--overlap', '1', '--overlap', '2', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.stderr).toBe('');
    expect(built.code).toBe(0);

    // Drop the last song (goodness): overlap after song 2 becomes invalid at the new end and is cleanly dropped.
    const droppedLast = await run(['edit', projectFolder(workspace), '--drop', 'goodness']);
    expect(droppedLast.stderr).toBe('');
    expect(droppedLast.code).toBe(0);

    let recipe = await readRecipeJson(projectFolder(workspace));
    expect(recipe.songs.map((song) => song.folder)).toEqual([GRACE, GREAT_ARE]);
    expect(recipe.transitions).toEqual({ 1: { type: 'overlap' } });
    expect((await readdir(join(projectFolder(workspace), 'Songs'))).toSorted()).toEqual(['Great Are You Lord', 'This Is Amazing Grace']);

    // Drop song 1 by position.
    const droppedFirst = await run(['edit', projectFolder(workspace), '--drop', '1']);
    expect(droppedFirst.stderr).toBe('');
    expect(droppedFirst.code).toBe(0);

    recipe = await readRecipeJson(projectFolder(workspace));
    expect(recipe.songs.map((song) => song.folder)).toEqual([GREAT_ARE]);
    expect(recipe.transitions).toEqual({});
    expect((await readdir(join(projectFolder(workspace), 'Songs'))).toSorted()).toEqual(['Great Are You Lord']);
  }, 20_000);
});

describe('preserving Live edits across build-set edit', { timeout: 30_000 }, () => {
  it('carries every untouched song\'s locators as Live has them, and its volumes and clip gains, across --swap, --add, and --drop', async () => {
    const workspace = await createWorkspace();
    await addPadTrack(workspace);
    await addPad(workspace, 'A', 120);
    await addPad(workspace, 'D', 120);

    const built = await run(['goodness', 'trust', 'grace', '--pad', '1=A', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.stderr).toBe('');
    expect(built.code).toBe(0);

    // Simulate rehearsal edits saved in Ableton Live on the built .als:
    // - Song 1 (Goodness): +SKIP on Verse 1, +LOOP:2 on the 2nd Chorus, >>> Chorus@2 on Bridge, +LOOP on Pad
    // - Song 2 (Trust, about to be swapped): +SKIP on Verse 1 (must NOT transfer to replacement!)
    // - Song 3 (Grace): +LOOP on Bridge, a flag before the title on its Count Off, and +LOOP:1 on its Outro
    // - Song 1: a section renamed with no flag in it, and a locator added in Live
    // - Track mixer volumes on GroupTrack (KEYS), AudioTrack slot (Drums 1), single tracks (GUIDE, PAD), and MainTrack
    // - Clip SampleVolume on Song 1's Piano clip
    await mutateAlsXml(setPath(workspace), (xml) => {
      let next = xml;
      next = renameLocator(next, '1 - Verse 1', '1 - Verse 1 +SKIP');
      next = renameLocator(next, '1 - Chorus', '1 - Chorus +LOOP:2', 1);
      next = renameLocator(next, '1 - Bridge', '1 - Bridge >>> Chorus@2');
      next = renameLocator(next, '1 - Pad', '1 - Pad +LOOP');
      next = renameLocator(next, '2 - Verse 1', '2 - Verse 1 +SKIP');
      next = renameLocator(next, '3 - Bridge', '3 - Bridge +LOOP');
      next = renameLocator(next, '3 - Count Off (This Is Amazing Grace)', '3 - Count Off +skip (This Is Amazing Grace)');
      next = renameLocator(next, '3 - Outro', '3 - Outro +LOOP:1');
      next = renameLocator(next, '1 - Verse 2', '1 - Verse 2 (soft)');
      next = addLocator(next, '1 - Intro', '1 - Band Hold', 100);
      next = setTrackMixerVolume(next, 'KEYS', '0.72');
      next = setTrackMixerVolume(next, 'Drums 1', '0.84');
      next = setTrackMixerVolume(next, 'GUIDE', '0.55');
      next = setTrackMixerVolume(next, 'PAD', '0.62');
      next = setMainTrackVolume(next, '0.91');
      next = setClipSampleVolume(next, 'Songs/Goodness of God/Piano.wav', '0.77');
      return next;
    });

    // 1. Swap song 2 (Trust -> Great Are You Lord): Song 1 and Song 3 keep every edit, Song 2 starts clean.
    const swapped = await run(['edit', projectFolder(workspace), '--swap', '2', 'great are']);
    expect(swapped.stderr).toBe('');
    expect(swapped.code).toBe(0);

    let root = await readSet(setPath(workspace));
    let names = locatorList(root).map((locator) => locator.name);
    expect(names).toContain('1 - Verse 1 +SKIP');
    expect(names.filter((name) => name.startsWith('1 - Chorus'))).toEqual(['1 - Chorus', '1 - Chorus +LOOP:2', '1 - Chorus', '1 - Chorus']);
    expect(names).toContain('1 - Bridge >>> Chorus@2');
    expect(names).toContain('1 - Pad +LOOP');
    expect(names).toContain('3 - Bridge +LOOP');
    // Replacement song 2 must NOT inherit old song 2's +SKIP flag.
    expect(names.filter((name) => name.startsWith('2 - ') && name.includes('+SKIP'))).toEqual([]);
    expect(names).toEqual(expect.arrayContaining(['1 - Verse 2 (soft)', '1 - Band Hold', '3 - Count Off +skip (This Is Amazing Grace)', '3 - Outro +LOOP:1']));
    expect(names).not.toContain('1 - Verse 2');
    expect(names).not.toContain('3 - Outro');
    expect(locatorList(root).find((locator) => locator.name === '1 - Band Hold')?.time).toBe(100);
    let parsed = parseSet(locatorList(root));
    expect(parsed.warnings).toEqual([]);
    expect(parsed.songs.map((song) => song.title)).toEqual(['Goodness of God', 'Great Are You Lord', 'This Is Amazing Grace']);

    expect(mixerVolume(root, 'KEYS')).toBe('0.72');
    expect(mixerVolume(root, 'Drums 1')).toBe('0.84');
    expect(mixerVolume(root, 'GUIDE')).toBe('0.55');
    expect(mixerVolume(root, 'PAD')).toBe('0.62');
    expect(mainTrackVolume(root)).toBe('0.91');

    const pianoVolume = (set: typeof root) => {
      const clip = slots(set, 'KEYS')
        .flatMap(arrangementClips)
        .find((candidate) => value(candidate, 'SampleRef', 'FileRef', 'RelativePath') === 'Songs/Goodness of God/Piano.wav');
      return clip && value(clip, 'SampleVolume');
    };
    expect(pianoVolume(root)).toBe('0.77');

    // 2. Drop song 2 (Great Are You Lord): Song 3 (Grace) shifts to Song 2 and keeps its +LOOP on Bridge!
    const dropped = await run(['edit', projectFolder(workspace), '--drop', '2']);
    expect(dropped.stderr).toBe('');
    expect(dropped.code).toBe(0);

    root = await readSet(setPath(workspace));
    names = locatorList(root).map((locator) => locator.name);
    expect(names).toContain('1 - Verse 1 +SKIP');
    expect(names).toContain('1 - Chorus +LOOP:2');
    expect(names).toContain('1 - Bridge >>> Chorus@2');
    expect(names).toContain('1 - Pad +LOOP');
    expect(names).toContain('2 - Bridge +LOOP');
    expect(names).toEqual(expect.arrayContaining(['1 - Verse 2 (soft)', '1 - Band Hold', '2 - Count Off +skip (This Is Amazing Grace)', '2 - Outro +LOOP:1']));
    parsed = parseSet(locatorList(root));
    expect(parsed.warnings).toEqual([]);
    expect(parsed.songs.map((song) => song.title)).toEqual(['Goodness of God', 'This Is Amazing Grace']);
    expect(mixerVolume(root, 'KEYS')).toBe('0.72');
    expect(mixerVolume(root, 'Drums 1')).toBe('0.84');
    expect(mixerVolume(root, 'GUIDE')).toBe('0.55');
    expect(mixerVolume(root, 'PAD')).toBe('0.62');
    expect(mainTrackVolume(root)).toBe('0.91');
    expect(pianoVolume(root)).toBe('0.77');

    // 3. Add Trust In God at position 1 (--at 1): Goodness shifts 1 -> 2, Grace shifts 2 -> 3, all flags & volumes preserved!
    const added = await run(['edit', projectFolder(workspace), '--add', 'trust', '--at', '1']);
    expect(added.stderr).toBe('');
    expect(added.code).toBe(0);

    root = await readSet(setPath(workspace));
    names = locatorList(root).map((locator) => locator.name);
    expect(names).toContain('2 - Verse 1 +SKIP');
    expect(names).toContain('2 - Chorus +LOOP:2');
    expect(names).toContain('2 - Bridge >>> Chorus@2');
    expect(names).toContain('2 - Pad +LOOP');
    expect(names).toContain('3 - Bridge +LOOP');
    expect(names).toEqual(expect.arrayContaining(['2 - Verse 2 (soft)', '2 - Band Hold', '3 - Count Off +skip (This Is Amazing Grace)', '3 - Outro +LOOP:1']));
    const songTwoStart = locatorList(root).find((locator) => locator.name === '2 - Count Off (Goodness of God)')?.time;
    expect(locatorList(root).find((locator) => locator.name === '2 - Band Hold')?.time).toBe(songTwoStart! + 100);
    parsed = parseSet(locatorList(root));
    expect(parsed.warnings).toEqual([]);
    expect(parsed.songs.map((song) => song.title)).toEqual(['Trust In God', 'Goodness of God', 'This Is Amazing Grace']);
    // Newly added song 1 has no flags.
    expect(names.filter((name) => name.startsWith('1 - ') && /\+SKIP|\+LOOP|>>>/.test(name))).toEqual([]);
    expect(mixerVolume(root, 'KEYS')).toBe('0.72');
    expect(mixerVolume(root, 'PAD')).toBe('0.62');
    expect(mainTrackVolume(root)).toBe('0.91');
    expect(pianoVolume(root)).toBe('0.77');
    // Verify PAD clip exists on PAD track.
    expect(arrangementClips(singleTrack(root, 'PAD')).map(stemOf)).toEqual(['A']);
  }, 20_000);
});

describe('swapping a song for itself', { timeout: 30_000 }, () => {
  it('swapping a song for its own folder rebuilds it from the library and says so', async () => {
    const workspace = await createWorkspace();
    const built = await run(['goodness', 'trust', 'grace', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);
    const songTwo = (root: Awaited<ReturnType<typeof readSet>>) => locatorList(root).map((locator) => locator.name).filter((name) => name.startsWith('2 - '));
    const library = songTwo(await readSet(setPath(workspace)));
    await mutateAlsXml(setPath(workspace), (xml) => renameLocator(xml, '2 - Verse 1', '2 - Verse 1 (soft)'));

    const swapped = await run(['edit', projectFolder(workspace), '--swap', '2', 'trust']);

    expect(swapped.stderr).toBe('');
    expect(swapped.code).toBe(0);
    expect(swapped.stdout).toContain(`Song 2 is rebuilt from ${TRUST} in the library, so its locators and clip gains start as the library has them.`);
    expect(songTwo(await readSet(setPath(workspace)))).toEqual(library);
  }, 20_000);
});

describe('the song before the edited position', { timeout: 30_000 }, () => {
  it('a song added after a pad that ended the set leaves no Pad Out from the old set inside the new Pad section', async () => {
    const workspace = await createWorkspace();
    await addPadTrack(workspace);
    await addPad(workspace, 'A', 120);
    await addPad(workspace, 'D', 120);
    const built = await run(['goodness', 'trust', '--pad', '2', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);
    expect(locatorList(await readSet(setPath(workspace))).map((locator) => locator.name)).toContain('2 - Pad Out');

    const added = await run(['edit', projectFolder(workspace), '--add', 'grace']);

    expect(added.stderr).toBe('');
    expect(added.code).toBe(0);
    const root = await readSet(setPath(workspace));
    const songTwo = locatorList(root).map((locator) => locator.name).filter((name) => name.startsWith('2 - '));
    expect(songTwo).not.toContain('2 - Pad Out');
    expect(songTwo.slice(-2)).toEqual(['2 - Pad', '2 - End']);
    expect(parseSet(locatorList(root)).warnings).toEqual([]);
  }, 20_000);

  it('the song before a dropped last song keeps its renamed sections and gets back the sections its overlap had cut', async () => {
    const workspace = await createWorkspace();
    const built = await run(['grace', 'great are', 'goodness', '--overlap', '2', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);
    const before = locatorList(await readSet(setPath(workspace))).map((locator) => locator.name);
    expect(before).not.toContain('2 - Ending');
    await mutateAlsXml(setPath(workspace), (xml) => renameLocator(xml, '2 - Bridge', '2 - Bridge (soft)'));

    const dropped = await run(['edit', projectFolder(workspace), '--drop', '3']);

    expect(dropped.stderr).toBe('');
    expect(dropped.code).toBe(0);
    const root = await readSet(setPath(workspace));
    const songTwo = locatorList(root).map((locator) => locator.name).filter((name) => name.startsWith('2 - '));
    expect(songTwo).toContain('2 - Bridge (soft)');
    expect(songTwo.filter((name) => name === '2 - Bridge')).toHaveLength(1);
    expect(songTwo).toContain('2 - Ending');
    expect(songTwo.filter((name) => name === '2 - End')).toHaveLength(1);
    expect(songTwo.at(-1)).toBe('2 - End');
    expect(parseSet(locatorList(root)).warnings).toEqual([]);
  }, 20_000);

  it('an overlap from a named section stays through an edit, brings its cut sections back when it goes, and moves to the Ending on another song', async () => {
    const workspace = await createWorkspace();
    const names = async () => locatorList(await readSet(setPath(workspace))).map(({ name }) => name);
    expect((await run(['grace', 'great are', '--overlap', '1=Outro', '--date', DATE, ...buildPaths(workspace)])).code).toBe(0);

    expect((await run(['edit', projectFolder(workspace), '--swap', '2', 'goodness'])).stdout).toContain('overlap from Outro');
    expect(await names()).not.toContain('1 - Outro');

    expect((await run(['edit', projectFolder(workspace), '--drop', '2'])).code).toBe(0);
    expect(await names()).toEqual(expect.arrayContaining(['1 - Outro', '1 - Ending']));

    expect((await run(['grace', 'great are', '--overlap', '1=Outro', '--replace', projectFolder(workspace), '--date', DATE, ...buildPaths(workspace)])).code).toBe(0);
    const swapped = await run(['edit', projectFolder(workspace), '--swap', '1', 'goodness']);
    expect(swapped.code).toBe(0);
    expect(swapped.stdout).toContain('The overlap after song 1 started on Outro of This Is Amazing Grace, and now starts on the Ending of Goodness of God.');
  }, 20_000);

  it('a locator moved or deleted in Live brings no second loop or jump back into a song next to an edited one', async () => {
    const workspace = await createWorkspace();
    await addPadTrack(workspace);
    await addPad(workspace, 'A', 120);
    await addPad(workspace, 'D', 120);
    const order = ['Intro', 'Verse 1', 'Chorus', 'Verse 2', 'Chorus', 'Bridge', 'Bridge', 'Interlude', 'Chorus', 'Bridge', 'Interlude', 'Chorus', 'Vamp', 'Chorus', 'Tag', 'Ending'];
    const built = await buildSet({
      library: workspace.library,
      template: workspace.template,
      stemMap: await readStemMap(),
      songs: [GOODNESS, GRACE],
      transitions: { 1: { type: 'pad' } },
      orders: { 1: { order, notes: ['loop Vamp'] } },
      date: DATE,
      outputRoot: workspace.outputRoot,
    });
    expect(built.ok).toBe(true);
    // The Vamp's loop dragged a bar later, and the planned jump deleted.
    await mutateAlsXml(setPath(workspace), (xml) => {
      const vamp = /<Locator Id="\d+">(?:(?!<\/Locator>)[\s\S])*?<Name Value="1 - Vamp \+LOOP" \/>[\s\S]*?<\/Locator>/;
      const jump = /\n\t*<Locator Id="\d+">(?:(?!<\/Locator>)[\s\S])*?<Name Value="1 - Chorus (?:&gt;|>){3} Bridge@2" \/>[\s\S]*?<\/Locator>/;
      expect([vamp.test(xml), jump.test(xml)]).toEqual([true, true]);
      return xml.replace(vamp, (block) => block.replace(/<Time Value="([^"]*)" \/>/, (_, time: string) => `<Time Value="${Number(time) + 4}" />`)).replace(jump, '');
    });

    const swapped = await editSet({ folder: projectFolder(workspace), action: { kind: 'swap', song: '2', replacement: 'trust' } });

    expect(swapped.ok).toBe(true);
    const names = locatorList(await readSet(setPath(workspace))).map(({ name }) => name);
    expect(names.filter((name) => /^1 - .*(\+|>>>)/.test(name))).toEqual(['1 - Vamp +LOOP']);
  });

  it('a section an overlap had cut comes back with the flag its Planning Center order gives it', async () => {
    const workspace = await createWorkspace();
    const order = ['Intro', 'Verse 1', 'Chorus', 'Verse 2', 'Chorus', 'Bridge', 'Bridge', 'Interlude', 'Chorus', 'Vamp', 'Chorus', 'Tag'];
    const built = await buildSet({
      library: workspace.library,
      template: workspace.template,
      stemMap: await readStemMap(),
      songs: [GOODNESS, GRACE],
      transitions: { 1: { type: 'overlap' } },
      orders: { 1: { order, notes: [] } },
      date: DATE,
      outputRoot: workspace.outputRoot,
    });
    expect(built.ok).toBe(true);
    expect(locatorList(await readSet(setPath(workspace))).map(({ name }) => name)).not.toContain('1 - Ending');

    const dropped = await editSet({ folder: projectFolder(workspace), action: { kind: 'drop', song: '2' } });

    expect(dropped.ok).toBe(true);
    expect(locatorList(await readSet(setPath(workspace))).map(({ name }) => name)).toContain('1 - Ending +SKIP');
  });

  it('a song a hand-edited recipe gives an overlap after the last song takes its End from the new build once a song is added after it', async () => {
    const workspace = await createWorkspace();
    const built = await run(['trust', 'grace', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);
    const folder = projectFolder(workspace);
    const ending = locatorList(await readSet(setPath(workspace))).find((locator) => locator.name === '2 - Ending')!;
    const recipe = await readRecipeJson(folder);
    await writeFile(recipePath(folder), JSON.stringify({ ...recipe, transitions: { 2: { type: 'overlap' } } }, null, 2));

    const added = await run(['edit', folder, '--add', 'goodness']);

    expect(added.stderr).toBe('');
    expect(added.code).toBe(0);
    const songTwo = locatorList(await readSet(setPath(workspace))).filter((locator) => locator.name.startsWith('2 - '));
    expect(songTwo.map((locator) => locator.name)).not.toContain('2 - Ending');
    expect(songTwo.at(-1)).toEqual({ time: ending.time, name: '2 - End' });
    expect(songTwo.every((locator) => locator.time <= ending.time)).toBe(true);
  }, 20_000);

  it('a song with an unchanged gap before an edit keeps deleted and moved locators verbatim', async () => {
    const workspace = await createWorkspace();
    const built = await run(['goodness', 'trust', 'grace', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);
    const songOne = (locators: { time: number; name: string }[]) => locators.filter((locator) => locator.name.startsWith('1 - '));
    const verse = songOne(locatorList(await readSet(setPath(workspace)))).find((locator) => locator.name === '1 - Verse 1')!;
    await mutateAlsXml(setPath(workspace), (xml) =>
      xml
        .replace(/<Locator Id="\d+">(?:(?!<\/Locator>)[\s\S])*?<Name Value="1 - Intro" \/>[\s\S]*?<\/Locator>/, '')
        .replace(
          new RegExp(`(<Locator Id="\\d+">(?:(?!</Locator>)[\\s\\S])*?<Time Value=")${verse.time}(" />(?:(?!</Locator>)[\\s\\S])*?<Name Value="1 - Verse 1" />)`),
          `$1${verse.time - 4}$2`,
        ),
    );
    const edited = songOne(locatorList(await readSet(setPath(workspace))));

    const swapped = await run(['edit', projectFolder(workspace), '--swap', '2', 'great are']);

    expect(swapped.stderr).toBe('');
    expect(swapped.code).toBe(0);
    const after = songOne(locatorList(await readSet(setPath(workspace))));
    expect(after.map((locator) => locator.name)).not.toContain('1 - Intro');
    expect(after.filter((locator) => locator.name === '1 - Verse 1')).toEqual([{ time: verse.time - 4, name: '1 - Verse 1' }]);
    expect(after).toEqual(edited);
  }, 20_000);
});
