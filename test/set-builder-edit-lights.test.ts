import { existsSync } from 'node:fs';
import { chmod, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { recipePath } from '../src/set-builder/recipe.ts';
import { CHURCH_SHOW, startFakeEos } from './fake-eos.ts';
import { startFakeProPresenter } from './fake-propresenter.ts';
import { addWeeklyShow, copySongAs, createWorkspace, GOODNESS, GREAT_ARE, lightsPaths, projectFolder, writeConnectionsConfig } from './set-builder-harness.ts';
import { buildPaths, closeAfterEach, fakes, mutateAlsXml, readRecipeJson, renameLocator, run } from './set-builder-edit-harness.ts';

// `pnpm build-set edit` (test/set-builder-edit-harness.ts): the song cues in Eos after an edit, and the lights in the
// recipe.

closeAfterEach();

describe('Eos lighting cue regeneration on build-set edit', { timeout: 30_000 }, () => {
  it('records --lights settings in set-recipe.json and regenerates Eos cues automatically on --swap, --add, and --drop', async () => {
    const workspace = await createWorkspace();
    const THREE_PICTURES = '2026-11-15';
    await copySongAs(workspace, GREAT_ARE, 'Yes and Amen-Housefires-D-72.00bpm');
    await copySongAs(workspace, GOODNESS, 'I Speak Jesus-Here Be Lions-A-63.00bpm');

    const built = await run(['grace', 'yes and', 'trust', '--date', THREE_PICTURES, ...buildPaths(workspace)]);
    expect(built.stderr).toBe('');
    expect(built.code).toBe(0);

    const weekly = await addWeeklyShow(workspace, THREE_PICTURES, '2026-11-10 10-00-00', 'weekly-show');
    const eos = await startFakeEos();
    fakes.push(eos);
    const pro = await startFakeProPresenter();
    fakes.push(pro);
    pro.serveNovember12();
    eos.setShow(CHURCH_SHOW);
    eos.setShowPath(weekly);
    const connectionsConfig = await writeConnectionsConfig(workspace, eos.port, pro.port);

    const fastEnv = { EOS_TIMEOUT_MS: '2000', EOS_SETTLE_MS: '0', EOS_KEY_GAP_MS: '0', PROPRESENTER_TIMEOUT_MS: '2000', PROPRESENTER_AGAIN_MS: '0' };

    // Run --lights once: labels Song 1..3 (cues 1, 11, 22) and records lights settings in set-recipe.json.
    const lit = await run(['--lights', '--date', THREE_PICTURES, ...lightsPaths(workspace, connectionsConfig)], fastEnv);
    expect(lit.stderr).toBe('');
    expect(lit.code).toBe(0);

    const folder = projectFolder(workspace, THREE_PICTURES);
    const recipe = await readRecipeJson(folder);
    expect(recipe.lights).toEqual({
      showFolder: workspace.showFolder,
      connectionsConfig,
      labelled: ['This Is Amazing Grace', 'Yes and Amen', 'Trust In God'],
    });
    expect(eos.cues().filter((cue) => ['1', '11', '22'].includes(cue.number)).map((cue) => cue.label)).toEqual([
      'This Is Amazing Grace',
      'Yes and Amen',
      'Trust In God',
    ]);

    // Mirror Eos's saved show file on disk so newestWeeklyShow matches the open show path.
    await writeFile(eos.showPath()!, 'saved-show-1');

    // Now swap song 3 (Trust In God -> I Speak Jesus) via build-set edit: Eos cue 22 must automatically update!
    const swapped = await run(['edit', folder, '--swap', '3', 'i speak'], fastEnv);
    expect(swapped.stderr).toBe('');
    expect(swapped.code).toBe(0);
    expect(swapped.stdout).toContain('3. I Speak Jesus  cue 1/22');
    expect(eos.cues().filter((cue) => ['1', '11', '22'].includes(cue.number)).map((cue) => cue.label)).toEqual([
      'This Is Amazing Grace',
      'Yes and Amen',
      'I Speak Jesus',
    ]);

    await writeFile(eos.showPath()!, 'saved-show-2');

    // Drop song 2 (Yes and Amen): cues become Grace (1), I Speak Jesus (11), and cue 22 resets to "Song 3"!
    const dropped = await run(['edit', folder, '--drop', '2'], fastEnv);
    expect(dropped.stderr).toBe('');
    expect(dropped.code).toBe(0);
    expect(eos.cues().filter((cue) => ['1', '11', '22'].includes(cue.number)).map((cue) => cue.label)).toEqual([
      'This Is Amazing Grace',
      'I Speak Jesus',
      'Song 3',
    ]);

    await writeFile(eos.showPath()!, 'saved-show-3');

    // Add Yes and Amen back at the end: reuses reset cue 22 ("Song 3") cleanly!
    const added = await run(['edit', folder, '--add', 'yes and'], fastEnv);
    expect(added.stderr).toBe('');
    expect(added.code).toBe(0);
    expect(eos.cues().filter((cue) => ['1', '11', '22'].includes(cue.number)).map((cue) => cue.label)).toEqual([
      'This Is Amazing Grace',
      'I Speak Jesus',
      'Yes and Amen',
    ]);
  }, 45_000);

  it('a --lights retry after an edit whose lights step failed relabels the swapped song\'s cue', async () => {
    const workspace = await createWorkspace();
    const THREE_PICTURES = '2026-11-15';
    await copySongAs(workspace, GREAT_ARE, 'Yes and Amen-Housefires-D-72.00bpm');
    await copySongAs(workspace, GOODNESS, 'I Speak Jesus-Here Be Lions-A-63.00bpm');
    const built = await run(['grace', 'yes and', 'trust', '--date', THREE_PICTURES, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);
    const weekly = await addWeeklyShow(workspace, THREE_PICTURES, '2026-11-10 10-00-00', 'weekly-show');
    const eos = await startFakeEos();
    fakes.push(eos);
    const pro = await startFakeProPresenter();
    fakes.push(pro);
    pro.serveNovember12();
    eos.setShow(CHURCH_SHOW);
    eos.setShowPath(weekly);
    const connectionsConfig = await writeConnectionsConfig(workspace, eos.port, pro.port);
    const fastEnv = { EOS_TIMEOUT_MS: '2000', EOS_SETTLE_MS: '0', EOS_KEY_GAP_MS: '0', PROPRESENTER_TIMEOUT_MS: '2000', PROPRESENTER_AGAIN_MS: '0' };
    const lit = await run(['--lights', '--date', THREE_PICTURES, ...lightsPaths(workspace, connectionsConfig)], fastEnv);
    expect(lit.code).toBe(0);
    await writeFile(eos.showPath()!, 'saved-show-1');
    const folder = projectFolder(workspace, THREE_PICTURES);

    await eos.refuse();
    const swapped = await run(['edit', folder, '--swap', '3', 'i speak'], fastEnv);
    expect(swapped.code).toBe(1);
    expect(swapped.stderr).toMatch(/The lights step is not done/);
    let recipe = await readRecipeJson(folder);
    expect(recipe.songs.map((song) => song.title)).toEqual(['This Is Amazing Grace', 'Yes and Amen', 'I Speak Jesus']);
    expect(recipe.lights?.labelled).toEqual(['This Is Amazing Grace', 'Yes and Amen', 'Trust In God']);

    await eos.accept();
    const retry = await run(['--lights', '--date', THREE_PICTURES, ...lightsPaths(workspace, connectionsConfig)], fastEnv);

    expect(retry.stderr).toBe('');
    expect(retry.code).toBe(0);
    expect(retry.stdout).toContain('3. I Speak Jesus  cue 1/22');
    expect(eos.cues().filter((cue) => ['1', '11', '22'].includes(cue.number)).map((cue) => cue.label)).toEqual([
      'This Is Amazing Grace',
      'Yes and Amen',
      'I Speak Jesus',
    ]);
    recipe = await readRecipeJson(folder);
    expect(recipe.lights?.labelled).toEqual(['This Is Amazing Grace', 'Yes and Amen', 'I Speak Jesus']);
  }, 45_000);
});

describe('recording the lights in the recipe', { timeout: 30_000 }, () => {
  const fastEnv = { EOS_TIMEOUT_MS: '10000', EOS_SETTLE_MS: '0', EOS_KEY_GAP_MS: '0', PROPRESENTER_TIMEOUT_MS: '2000', PROPRESENTER_AGAIN_MS: '0' };
  const THREE_PICTURES = '2026-11-15';

  async function litWorkspace() {
    const workspace = await createWorkspace();
    await copySongAs(workspace, GREAT_ARE, 'Yes and Amen-Housefires-D-72.00bpm');
    await copySongAs(workspace, GOODNESS, 'I Speak Jesus-Here Be Lions-A-63.00bpm');
    const built = await run(['grace', 'yes and', 'trust', '--date', THREE_PICTURES, ...buildPaths(workspace)]);
    expect(built.code).toBe(0);
    const weekly = await addWeeklyShow(workspace, THREE_PICTURES, '2026-11-10 10-00-00', 'weekly-show');
    const eos = await startFakeEos();
    fakes.push(eos);
    const pro = await startFakeProPresenter();
    fakes.push(pro);
    pro.serveNovember12();
    eos.setShow(CHURCH_SHOW);
    eos.setShowPath(weekly);
    const connectionsConfig = await writeConnectionsConfig(workspace, eos.port, pro.port);
    return { workspace, eos, connectionsConfig, folder: projectFolder(workspace, THREE_PICTURES) };
  }

  it('lights.labelled records the title written from the Live set so a later edit relabels a renamed Count Off cue', async () => {
    const { workspace, eos, connectionsConfig, folder } = await litWorkspace();
    const alsPath = join(folder, `${THREE_PICTURES} Sunday.als`);
    await mutateAlsXml(alsPath, (xml) =>
      renameLocator(renameLocator(xml, '1 - Count Off (This Is Amazing Grace)', '1 - Count Off (Amazing Grace)'), '3 - Count Off (Trust In God)', '3 - Count Off (Trust)'),
    );
    const songCues = () => eos.cues().filter((cue) => ['1', '11', '22'].includes(cue.number)).map((cue) => cue.label);

    const lit = await run(['--lights', '--date', THREE_PICTURES, ...lightsPaths(workspace, connectionsConfig)], fastEnv);
    expect(lit.stderr).toBe('');
    expect(lit.code).toBe(0);
    expect(songCues()).toEqual(['Amazing Grace', 'Yes and Amen', 'Trust']);
    expect((await readRecipeJson(folder)).lights?.labelled).toEqual(['Amazing Grace', 'Yes and Amen', 'Trust']);
    const cueNumbers = eos.cues().map((cue) => cue.number);
    await writeFile(eos.showPath()!, 'saved-show-1');

    const first = await run(['edit', folder, '--swap', '1', 'i speak'], fastEnv);
    expect(first.stderr).toBe('');
    expect(first.code).toBe(0);
    expect(songCues()).toEqual(['I Speak Jesus', 'Yes and Amen', 'Trust']);
    expect((await readRecipeJson(folder)).lights?.labelled).toEqual(['I Speak Jesus', 'Yes and Amen', 'Trust']);
    await writeFile(eos.showPath()!, 'saved-show-2');

    const last = await run(['edit', folder, '--swap', '3', 'goodness'], fastEnv);
    expect(last.stderr).toBe('');
    expect(last.code).toBe(0);
    expect(songCues()).toEqual(['I Speak Jesus', 'Yes and Amen', 'Goodness of God']);
    expect(eos.cues().map((cue) => cue.number)).toEqual(cueNumbers);
    expect((await readRecipeJson(folder)).lights?.labelled).toEqual(['I Speak Jesus', 'Yes and Amen', 'Goodness of God']);
  }, 45_000);

  it('--lights on a set whose recipe does not parse says the cues will not follow an edit, and exits 1', async () => {
    const { workspace, eos, connectionsConfig, folder } = await litWorkspace();
    await writeFile(recipePath(folder), '{ invalid');

    const lit = await run(['--lights', '--date', THREE_PICTURES, ...lightsPaths(workspace, connectionsConfig)], fastEnv);

    expect(lit.code).toBe(1);
    expect(lit.stderr.trim().split('\n')).toHaveLength(1);
    expect(lit.stderr).toMatch(/The lights are done, but the set's recipe cannot record them, so build-set edit will not relabel the cues: .*not valid JSON/);
    expect(lit.stdout).toContain('3. Trust In God  cue 1/22');
    expect(eos.cues().find((cue) => cue.number === '22')?.label).toBe('Trust In God');
    expect(await readFile(recipePath(folder), 'utf8')).toBe('{ invalid');
  }, 45_000);

  it('--lights on a set with no recipe labels the cues and exits 0 with nothing on stderr', async () => {
    const { workspace, eos, connectionsConfig, folder } = await litWorkspace();
    await rm(recipePath(folder));

    const lit = await run(['--lights', '--date', THREE_PICTURES, ...lightsPaths(workspace, connectionsConfig)], fastEnv);

    expect(lit.stderr).toBe('');
    expect(lit.code).toBe(0);
    expect(eos.cues().find((cue) => cue.number === '22')?.label).toBe('Trust In God');
    expect(existsSync(recipePath(folder))).toBe(false);
  }, 45_000);

  it('an edit whose lights step succeeds but whose recipe cannot record it says so, and exits 1', async () => {
    const { workspace, eos, connectionsConfig, folder } = await litWorkspace();
    const lit = await run(['--lights', '--date', THREE_PICTURES, ...lightsPaths(workspace, connectionsConfig)], fastEnv);
    expect(lit.code).toBe(0);
    await writeFile(eos.showPath()!, 'saved-show-1');
    const recordedBefore = (await readRecipeJson(folder)).lights?.labelled;

    eos.holdReads();
    const reads = eos.received.length;
    const editing = run(['edit', folder, '--swap', '3', 'i speak'], fastEnv);
    const deadline = Date.now() + 15_000;
    while (!eos.received.slice(reads).some((message) => message.address.startsWith('/eos/get/cue/'))) {
      if (Date.now() > deadline) throw new Error('The edit never read the cue list.');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    await chmod(folder, 0o555);
    eos.releaseReads();
    const edited = await editing.finally(() => chmod(folder, 0o755));

    expect(edited.code).toBe(1);
    expect(edited.stderr).toMatch(/The lights are done, but the set's recipe cannot record them, so build-set edit will not relabel the cues: .*EACCES/);
    expect(edited.stdout).toContain('3. I Speak Jesus  cue 1/22');
    expect(eos.cues().find((cue) => cue.number === '22')?.label).toBe('I Speak Jesus');
    expect((await readRecipeJson(folder)).songs.map((song) => song.title)).toEqual(['This Is Amazing Grace', 'Yes and Amen', 'I Speak Jesus']);
    expect((await readRecipeJson(folder)).lights?.labelled).toEqual(recordedBefore);
  }, 45_000);
});
