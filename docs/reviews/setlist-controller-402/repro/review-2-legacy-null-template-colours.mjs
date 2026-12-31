// Repro for setlist-controller#402 adversarial review (Finding 2):
// On a show whose trailing song was dropped before #402 (so cue 22 is labelled "Song 3" while
// still holding Song 3's colour, and set-recipe.json has no templateColours), an intermediate
// lights/edit run on #402 writes {"1":null,"11":null} into recipe.lights.templateColours.
// A subsequent `edit --add` of a song with no picture sees `recorded !== undefined` and
// `unlabelled === true`, reads cue 22's dropped-song colour as the template's, records it back,
// and prints "template colour".
//
// Exits 1 while broken, 0 once fixed.
// Run from repo root:
//   node docs/reviews/setlist-controller-402/repro/review-2-legacy-null-template-colours.mjs

import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { runBuildSetCli } from '../../../../src/set-builder/main.ts';
import { recipePath } from '../../../../src/set-builder/recipe.ts';
import { CHURCH_SHOW, startFakeEos } from '../../../../test/fake-eos.ts';
import { startFakeProPresenter } from '../../../../test/fake-propresenter.ts';
import { addWeeklyShow, copySongAs, createWorkspace, GREAT_ARE, lightsPaths, projectFolder, removeWorkspaces, writeConnectionsConfig } from '../../../../test/set-builder-harness.ts';

const SIX = [1, 2, 3, 16, 17, 18];
const FRONT = [2.5, 0, 100];
const BACK = [50.5, 50.75, 100];
const each = (channels, levels) => Object.fromEntries(channels.map((c) => [c, levels]));
const LEVELS = {
  '0.5': { ...each([1, 2, 3], { intensity: 0, colour: FRONT }), ...each([16, 17, 18], { intensity: 30, colour: BACK }) },
  '1': { ...each([1, 2, 3], { intensity: 62 }), ...each([16, 17, 18], { intensity: 63 }) },
  '11': { ...each([1, 2, 3], { intensity: 70 }), ...each([16, 17, 18], { intensity: 71 }) },
  '22': { ...each([1, 2, 3], { intensity: 80 }), ...each([16, 17, 18], { intensity: 81 }) },
  '35': { 1: { intensity: 0 }, 16: { intensity: 0 }, 17: { intensity: 59 }, 18: { intensity: 71 } },
};
const DATE = '2026-11-15';
const colours = (eos, cue) => SIX.map((c) => eos.levels()[cue]?.[c]?.colour);

const workspace = await createWorkspace();
const eos = await startFakeEos();
const pro = await startFakeProPresenter();
try {
  await copySongAs(workspace, GREAT_ARE, 'Yes and Amen-Housefires-D-72.00bpm');
  const env = { HOME: workspace.dir, EOS_TIMEOUT_MS: '10000', EOS_SETTLE_MS: '0', EOS_KEY_GAP_MS: '0', PROPRESENTER_TIMEOUT_MS: '2000', PROPRESENTER_AGAIN_MS: '0' };
  const buildArgs = ['grace', 'yes and', 'yes and', '--date', DATE, '--library', workspace.library, '--template', workspace.template, '--output-root', workspace.outputRoot, '--set-manifest', workspace.setManifest, '--show-folder', workspace.showFolder];
  assert.equal((await runBuildSetCli(buildArgs, { env })).code, 0);

  pro.serveNovember12();
  eos.setShow(CHURCH_SHOW);
  eos.setLevels(LEVELS);
  eos.setShowPath(await addWeeklyShow(workspace, DATE, '2026-11-10 10-00-00', 'weekly-show'));
  const config = await writeConnectionsConfig(workspace, eos.port, pro.port);
  const folder = projectFolder(workspace, DATE);
  const template22 = colours(eos, '22');

  // Establish the exact state produced on main (pre-#402) after lighting 3 songs and dropping song 3:
  // cue 22 is labelled "Song 3", holds Song 3's picture colour, and set-recipe.json has no templateColours.
  assert.equal((await runBuildSetCli(['--lights', '--date', DATE, ...lightsPaths(workspace, config)], { env })).code, 0);
  await writeFile(eos.showPath(), 'saved-1');
  const song3Colour = colours(eos, '22');
  assert.notDeepEqual(song3Colour, template22);

  const r1 = JSON.parse(await readFile(recipePath(folder), 'utf8'));
  delete r1.lights.templateColours;
  await writeFile(recipePath(folder), JSON.stringify(r1));
  assert.equal((await runBuildSetCli(['edit', folder, '--drop', '3'], { env })).code, 0);
  await writeFile(eos.showPath(), 'saved-2');
  const r2 = JSON.parse(await readFile(recipePath(folder), 'utf8'));
  delete r2.lights.templateColours;
  await writeFile(recipePath(folder), JSON.stringify(r2));
  assert.equal(eos.cues().find((c) => c.number === '22')?.label, 'Song 3');
  assert.deepEqual(colours(eos, '22'), song3Colour);

  // Intermediate run on #402 writes {"1":null,"11":null} into recipe.lights.templateColours.
  assert.equal((await runBuildSetCli(['--lights', '--date', DATE, ...lightsPaths(workspace, config)], { env })).code, 0);
  await writeFile(eos.showPath(), 'saved-3');
  const r3 = JSON.parse(await readFile(recipePath(folder), 'utf8'));
  console.log('After intermediate --lights, templateColours:', JSON.stringify(r3.lights.templateColours));

  // Adding a song with no picture must NOT report "template colour" while keeping Song 3's dropped colour.
  const added = await runBuildSetCli(['edit', folder, '--add', 'goodness'], { env });
  assert.equal(added.code, 0, added.stderr);
  const line3 = added.stdout.split('\n').find((line) => line.startsWith('3. Goodness of God  cue 1/22'));
  console.log('Song 3 lights line:', line3);
  console.log('cue 22 matches dropped song colour?', JSON.stringify(colours(eos, '22')) === JSON.stringify(song3Colour));
  assert.match(line3 ?? '', /colour kept, the template's is not known/, 'must not claim "template colour" for a cue holding a dropped song colour');
} finally {
  await eos.close();
  await pro.close();
  await removeWorkspaces();
}
