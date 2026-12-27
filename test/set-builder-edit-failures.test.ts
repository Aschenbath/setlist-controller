import { spawnSync } from 'node:child_process';
import { chmod, cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SET_MANIFEST_CHECK_MS } from '../src/server/set-manifest.ts';
import { parseSet } from '../src/server/set-parser.ts';
import { keepReplacedSet } from '../src/set-builder/audio.ts';
import { buildSet } from '../src/set-builder/build-set.ts';
import { editSet } from '../src/set-builder/edit-set.ts';
import { recipePath, SET_RECIPE_FILE } from '../src/set-builder/recipe.ts';
import { CHARTS_API } from '../src/shared/routes.ts';
import type { SetCharts } from '../src/shared/set-manifest.ts';
import type { Snapshot } from '../src/shared/snapshot.ts';
import { loaded, readSetup, startRig, type Rig } from './harness.ts';
import { addPad, addPadTrack, createWorkspace, DATE, GOODNESS, GRACE, GREAT_ARE, locatorList, projectFolder, readSet, readStemMap, removeLocator, setPath, snapshotFolder, TRUST, type Workspace } from './set-builder-harness.ts';
import { buildPaths, closeAfterEach, readManifestJson, readRecipeJson, rig, run, setRig } from './set-builder-edit-harness.ts';

// `pnpm build-set edit` (test/set-builder-edit-harness.ts): an edit that fails, what it leaves as it was, and the
// server that watches the manifest.

closeAfterEach();

describe('validation errors and atomic failure safety', { timeout: 30_000 }, () => {
  it('an edit keeps everything of the old set it does not write, and the replaced set in Backup', async () => {
    const workspace = await createWorkspace();
    const built = await run(['grace', 'goodness', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);
    const folder = projectFolder(workspace);
    const liveBackup = join(folder, 'Backup', `${DATE} Sunday [2026-11-28 101500].als`);
    const take = join(folder, 'Samples', 'Recorded', 'take 1.wav');
    await mkdir(join(folder, 'Backup'), { recursive: true });
    await writeFile(liveBackup, 'a backup Live saved');
    await mkdir(join(folder, 'Samples', 'Recorded'), { recursive: true });
    await writeFile(take, 'a take recorded in rehearsal');
    const setBefore = await readFile(setPath(workspace));

    const edited = await run(['edit', folder, '--add', 'trust']);

    expect(edited.stderr).toBe('');
    expect(edited.code).toBe(0);
    expect(await readFile(liveBackup, 'utf8')).toBe('a backup Live saved');
    expect(await readFile(take, 'utf8')).toBe('a take recorded in rehearsal');
    const kept = (await readdir(join(folder, 'Backup'))).filter((entry) => entry.startsWith(`${DATE} Sunday (before edit `) && entry.endsWith(').als'));
    expect(kept).toHaveLength(1);
    expect(await readFile(join(folder, 'Backup', kept[0]!))).toEqual(setBefore);
    expect((await readRecipeJson(folder)).songs.map((song) => song.folder)).toEqual([GRACE, GOODNESS, TRUST]);
  }, 20_000);

  it('an edit that cannot carry the old set across fails and leaves the set as it was', async () => {
    const workspace = await createWorkspace();
    const built = await run(['grace', 'goodness', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);
    const folder = projectFolder(workspace);
    const samples = join(folder, 'Samples');
    await mkdir(join(samples, 'Recorded'), { recursive: true });
    await writeFile(join(samples, 'Recorded', 'take 1.wav'), 'a take recorded in rehearsal');
    const folderBefore = await snapshotFolder(folder);

    await chmod(samples, 0o000);
    const edited = await run(['edit', folder, '--add', 'trust']).finally(() => chmod(samples, 0o755));

    expect(edited.code).toBe(1);
    expect(edited.stderr).toMatch(/EACCES|permission denied/i);
    expect(await snapshotFolder(folder)).toEqual(folderBefore);
    expect(await readdir(workspace.outputRoot)).toEqual([`${DATE} Sunday`]);
  }, 20_000);

  it('an edit that cannot keep the replaced set in a read-only Backup fails with that error and leaves the set as it was', async () => {
    const workspace = await createWorkspace();
    const built = await run(['grace', 'goodness', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);
    const folder = projectFolder(workspace);
    await mkdir(join(folder, 'Backup'));
    await writeFile(join(folder, 'Backup', `${DATE} Sunday [2026-11-28 101500].als`), 'a backup Live saved');
    await chmod(join(folder, 'Backup'), 0o555);
    const folderBefore = await snapshotFolder(folder);

    const edited = await run(['edit', folder, '--add', 'trust']).finally(() => spawnSync('chmod', ['-R', 'u+w', workspace.outputRoot]));

    expect(edited.code).toBe(1);
    expect(edited.stderr.trim().split('\n')).toHaveLength(1);
    expect(edited.stderr).toMatch(/EACCES.*before edit/);
    expect(await snapshotFolder(folder)).toEqual(folderBefore);
  }, 20_000);

  it('an edit whose set manifest cannot be written keeps the updated set, reports the manifest error, and exits 1', async () => {
    const workspace = await createWorkspace();
    const manifestFolder = join(workspace.dir, 'manifest');
    await mkdir(manifestFolder);
    const setManifest = join(manifestFolder, 'set-manifest.json');
    const paths = buildPaths(workspace).map((arg) => (arg === workspace.setManifest ? setManifest : arg));
    const built = await run(['grace', 'goodness', '--date', DATE, ...paths]);
    expect(built.code).toBe(0);
    const folder = projectFolder(workspace);
    const manifestBefore = await readFile(setManifest, 'utf8');
    await chmod(manifestFolder, 0o555);

    const added = await run(['edit', folder, '--add', 'trust']).finally(() => chmod(manifestFolder, 0o755));

    expect(added.code).toBe(1);
    expect(added.stdout).toContain('3. Trust In God');
    expect(added.stderr.trim().split('\n')).toHaveLength(1);
    expect(added.stderr).toMatch(/^The set is updated, but the set manifest .* cannot be written: .*EACCES/);
    expect((await readRecipeJson(folder)).songs.map((song) => song.folder)).toEqual([GRACE, GOODNESS, TRUST]);
    expect(parseSet(locatorList(await readSet(setPath(workspace)))).songs.map((song) => song.title)).toEqual(['This Is Amazing Grace', 'Goodness of God', 'Trust In God']);
    expect(await readFile(setManifest, 'utf8')).toBe(manifestBefore);
  }, 20_000);

  it('an edit carrying a read-only folder still updates set-manifest.json and exits 0', async () => {
    const workspace = await createWorkspace();
    const built = await run(['grace', 'goodness', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);
    const folder = projectFolder(workspace);
    const recorded = join(folder, 'Samples', 'Recorded');
    await mkdir(recorded, { recursive: true });
    await writeFile(join(recorded, 'take 1.wav'), 'a take recorded in rehearsal');
    await chmod(recorded, 0o555);

    const added = await run(['edit', folder, '--add', 'trust']).finally(() => spawnSync('chmod', ['-R', 'u+w', workspace.outputRoot]));

    expect(added.stderr).toBe('');
    expect(added.code).toBe(0);
    expect((await readRecipeJson(folder)).songs.map((song) => song.folder)).toEqual([GRACE, GOODNESS, TRUST]);
    expect((await readManifestJson(workspace.setManifest)).songs.map((song) => song.title)).toEqual(['This Is Amazing Grace', 'Goodness of God', 'Trust In God']);
    expect(await readFile(join(recorded, 'take 1.wav'), 'utf8')).toBe('a take recorded in rehearsal');
    const left = (await readdir(workspace.outputRoot)).filter((entry) => entry !== `${DATE} Sunday`);
    expect(left).toHaveLength(1);
    expect(left[0]).toMatch(new RegExp(`^\\.${DATE} Sunday replacing `));

    const dropped = await run(['edit', folder, '--drop', '1']);
    expect(dropped.stderr).toBe('');
    expect(dropped.code).toBe(0);
    expect((await readManifestJson(workspace.setManifest)).songs.map((song) => song.title)).toEqual(['Goodness of God', 'Trust In God']);
  }, 30_000);

  it('keeps a second replaced set from the same second under the next second, and never overwrites the first', async () => {
    const workspace = await createWorkspace();
    const project = join(workspace.dir, 'project');
    const als = join(workspace.dir, 'old.als');
    await mkdir(project);
    await writeFile(als, 'the set before the first edit');
    const second = new Date(2026, 10, 29, 10, 15, 0, 900);
    const clock = [second, second, new Date(2026, 10, 29, 10, 15, 1, 0)];

    await keepReplacedSet(als, project, `${DATE} Sunday`, () => clock.shift()!);
    await writeFile(als, 'the set before the second edit');
    await keepReplacedSet(als, project, `${DATE} Sunday`, () => clock.shift()!);

    expect(clock).toEqual([]);
    expect((await readdir(join(project, 'Backup'))).toSorted()).toEqual([
      `${DATE} Sunday (before edit 2026-11-29 10-15-00).als`,
      `${DATE} Sunday (before edit 2026-11-29 10-15-01).als`,
    ]);
    expect(await readFile(join(project, 'Backup', `${DATE} Sunday (before edit 2026-11-29 10-15-00).als`), 'utf8')).toBe('the set before the first edit');
    expect(await readFile(join(project, 'Backup', `${DATE} Sunday (before edit 2026-11-29 10-15-01).als`), 'utf8')).toBe('the set before the second edit');
  });

  it('keeping the replaced set throws what the disk throws when Backup cannot be written, without trying again', async () => {
    const workspace = await createWorkspace();
    const project = join(workspace.dir, 'project');
    const als = join(workspace.dir, 'old.als');
    await mkdir(join(project, 'Backup'), { recursive: true });
    await writeFile(als, 'the set before the edit');
    let reads = 0;

    await chmod(join(project, 'Backup'), 0o555);
    const kept = keepReplacedSet(als, project, `${DATE} Sunday`, () => (reads++, new Date(2026, 10, 29, 10, 15, 0))).finally(() => chmod(join(project, 'Backup'), 0o755));

    await expect(kept).rejects.toMatchObject({ code: 'EACCES' });
    expect(reads).toBe(1);
    expect(await readdir(join(project, 'Backup'))).toEqual([]);
  });

  it('an edit whose recorded template has moved fails with one line and leaves the set as it was', async () => {
    const workspace = await createWorkspace();
    const built = await run(['grace', 'goodness', 'trust', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);
    const folder = projectFolder(workspace);
    const moved = join(workspace.dir, 'moved', 'template.als');
    const recipe = await readRecipeJson(folder);
    await writeFile(recipePath(folder), JSON.stringify({ ...recipe, template: moved }, null, 2));
    const folderBefore = await snapshotFolder(folder);

    const edited = await run(['edit', folder, '--drop', '3']);

    expect(edited.code).toBe(1);
    expect(edited.stderr).toContain(moved);
    expect(edited.stderr.trim().split('\n')).toHaveLength(1);
    expect(await snapshotFolder(folder)).toEqual(folderBefore);
  }, 20_000);

  it('an edit of a copied set folder is refused and changes neither folder', async () => {
    const workspace = await createWorkspace();
    const built = await run(['grace', 'goodness', 'trust', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);
    const original = projectFolder(workspace);
    const copy = `${original} copy`;
    await cp(original, copy, { recursive: true });
    const originalBefore = await snapshotFolder(original);
    const copyBefore = await snapshotFolder(copy);

    const edited = await run(['edit', copy, '--drop', '1']);

    expect(edited.code).toBe(1);
    expect(edited.stderr).toContain(`which is ${original}.`);
    expect(await snapshotFolder(original)).toEqual(originalBefore);
    expect(await snapshotFolder(copy)).toEqual(copyBefore);
  }, 20_000);

  it('fails cleanly with no partial overwrite of the .als, project folder, or set-manifest.json', async () => {
    const workspace = await createWorkspace();
    await addPadTrack(workspace);
    await addPad(workspace, 'A', 120);

    const built = await run(['grace', 'goodness', 'trust', '--pad', '1', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.stderr).toBe('');
    expect(built.code).toBe(0);

    const folder = projectFolder(workspace);
    const folderBefore = await snapshotFolder(folder);
    const manifestBefore = await readFile(workspace.setManifest, 'utf8');

    const cases: { what: string; args: string[]; expectedCode: number; errorMatch: RegExp }[] = [
      { what: 'missing song selector', args: ['edit', folder, '--swap', 'nonexistent', 'great are'], expectedCode: 1, errorMatch: /matches no song/ },
      { what: 'ambiguous song selector', args: ['edit', folder, '--drop', 'God'], expectedCode: 1, errorMatch: /matches 2 songs/ },
      { what: 'out-of-range position', args: ['edit', folder, '--swap', '9', 'great are'], expectedCode: 1, errorMatch: /out of range/ },
      { what: 'missing replacement in library', args: ['edit', folder, '--swap', '2', 'nonexistent'], expectedCode: 1, errorMatch: /matches no song folder/ },
      { what: 'out-of-range --at', args: ['edit', folder, '--add', 'great are', '--at', '9'], expectedCode: 1, errorMatch: /--at must be a whole number from 1 to 4/ },
      { what: 'bad --at syntax', args: ['edit', folder, '--add', 'great are', '--at', '0'], expectedCode: 2, errorMatch: /--at must be a positive whole number/ },
      { what: '--at without --add', args: ['edit', folder, '--drop', '2', '--at', '1'], expectedCode: 2, errorMatch: /--at can only be used with --add/ },
      { what: 'missing --swap replacement', args: ['edit', folder, '--swap', '2'], expectedCode: 2, errorMatch: /--swap requires two arguments/ },
      { what: 'multiple edit actions', args: ['edit', folder, '--swap', '1', 'great are', '--drop', '2'], expectedCode: 2, errorMatch: /Give one edit action/ },
      { what: 'missing pad file for new song key (D)', args: ['edit', folder, '--swap', '2', 'great are'], expectedCode: 1, errorMatch: /has no D\.wav/ },
    ];

    for (const { what, args, expectedCode, errorMatch } of cases) {
      const result = await run(args);
      expect(result.code, what).toBe(expectedCode);
      expect(result.stderr, what).toMatch(errorMatch);
      expect(await snapshotFolder(folder), `${what} left folder intact`).toEqual(folderBefore);
      expect(await readFile(workspace.setManifest, 'utf8'), `${what} left manifest intact`).toBe(manifestBefore);
    }

    // Also test dropping the only song in a 1-song set.
    const single = await buildSet({
      library: workspace.library,
      template: workspace.template,
      stemMap: await readStemMap(),
      songs: ['grace'],
      date: '2026-10-25',
      outputRoot: workspace.outputRoot,
    });
    expect(single.ok).toBe(true);
    const singleFolder = projectFolder(workspace, '2026-10-25');
    const singleBefore = await snapshotFolder(singleFolder);
    const dropOnly = await editSet({ folder: singleFolder, action: { kind: 'drop', song: '1' } });
    expect(dropOnly.ok).toBe(false);
    if (!dropOnly.ok) expect(dropOnly.problems[0]).toMatch(/only song in the set/);
    expect(await snapshotFolder(singleFolder)).toEqual(singleBefore);
  }, 20_000);

  it('fails cleanly when a swapped song lacks Ending needed by an existing overlap, leaving existing files untouched', async () => {
    const workspace = await createWorkspace();
    await removeLocator(workspace, GREAT_ARE, 'Ending');

    const built = await run(['grace', 'goodness', '--overlap', '1', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.stderr).toBe('');
    expect(built.code).toBe(0);

    const folder = projectFolder(workspace);
    const folderBefore = await snapshotFolder(folder);
    const manifestBefore = await readFile(workspace.setManifest, 'utf8');

    const swapped = await run(['edit', folder, '--swap', '1', 'great are']);
    expect(swapped.code).toBe(1);
    expect(swapped.stderr).toMatch(/no locator named Ending/);
    expect(await snapshotFolder(folder)).toEqual(folderBefore);
    expect(await readFile(workspace.setManifest, 'utf8')).toBe(manifestBefore);
  });

  it('fails cleanly when set-recipe.json is missing or corrupt', async () => {
    const workspace = await createWorkspace();
    const built = await run(['grace', '--date', DATE, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);

    const folder = projectFolder(workspace);
    await writeFile(recipePath(folder), '{ invalid json');
    const corrupt = await editSet({ folder, action: { kind: 'add', song: 'goodness' } });
    expect(corrupt.ok).toBe(false);
    if (!corrupt.ok) expect(corrupt.problems[0]).toMatch(/not valid JSON/);

    await rm(recipePath(folder));
    const missing = await editSet({ folder, action: { kind: 'add', song: 'goodness' } });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.problems[0]).toContain(`No ${SET_RECIPE_FILE} found`);
  });
});

describe('server manifest-watch rig integration with build-set edit', { timeout: 30_000 }, () => {
  const revision = (wanted: number) =>
    Object.defineProperty((snapshot: Snapshot) => snapshot.chartRevision === wanted, 'name', { value: `chart revision ${wanted}` });
  const charts = (activeRig: Rig) => readSetup<SetCharts>(activeRig.server.httpPort, CHARTS_API, 'the charts');

  it('bumps chartRevision and serves updated songs and stemsKey when build-set edit rewrites set-manifest.json', async () => {
    const workspace = await createWorkspace();
    await mkdir(join(workspace.dir, 'manifest-dir'), { recursive: true });
    const manifestPath = join(workspace.dir, 'manifest-dir', 'set-manifest.json');
    const customWorkspace: Workspace = { ...workspace, setManifest: manifestPath };

    const built = await run(['grace', 'trust', '--date', DATE, ...buildPaths(customWorkspace)]);
    expect(built.stderr).toBe('');
    expect(built.code).toBe(0);

    const initialLocators = locatorList(await readSet(setPath(customWorkspace)));
    setRig(await startRig(initialLocators, {}, { setManifest: manifestPath }));
    const viewer = await rig!.connectViewer();
    expect((await viewer.snapshot(loaded)).chartRevision).toBe(1);
    expect((await charts(rig!)).songs.map(({ title, stemsKey }) => ({ title, stemsKey }))).toEqual([
      { title: 'This Is Amazing Grace', stemsKey: 'D' },
      { title: 'Trust In God', stemsKey: 'A' },
    ]);

    // Swap Trust In God (A) -> Great Are You Lord (D): the server's next check of set-manifest.json bumps chartRevision -> 2!
    const swapped = await run(['edit', projectFolder(customWorkspace), '--swap', '2', 'great are']);
    expect(swapped.stderr).toBe('');
    expect(swapped.code).toBe(0);

    await rig!.advanceConnected(SET_MANIFEST_CHECK_MS);
    await viewer.snapshot(revision(2));
    expect((await charts(rig!)).revision).toBe(2);
    expect((await charts(rig!)).songs.map(({ title, stemsKey }) => ({ title, stemsKey }))).toEqual([
      { title: 'This Is Amazing Grace', stemsKey: 'D' },
      { title: 'Great Are You Lord', stemsKey: 'D' },
    ]);

    // Drop song 1: bumps chartRevision -> 3!
    const dropped = await run(['edit', projectFolder(customWorkspace), '--drop', '1']);
    expect(dropped.stderr).toBe('');
    expect(dropped.code).toBe(0);

    await rig!.advanceConnected(SET_MANIFEST_CHECK_MS);
    await viewer.snapshot(revision(3));
    expect((await charts(rig!)).revision).toBe(3);
    expect((await charts(rig!)).songs.map(({ title, stemsKey }) => ({ title, stemsKey }))).toEqual([
      { title: 'Great Are You Lord', stemsKey: 'D' },
    ]);

    // A failing edit must NOT rewrite set-manifest.json or bump chartRevision.
    const failed = await run(['edit', projectFolder(customWorkspace), '--drop', '1']);
    expect(failed.code).toBe(1);
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect((await charts(rig!)).revision).toBe(3);
  }, 20_000);
});
