// Repro for setlist-controller#402 adversarial review (Finding 1):
// When Song 1's first locator in Live has no parenthesized title ("1 - Count Off"), readBuiltSet
// names it "Song 1" (matching songCueLabel "Song {n}"). On a second run (edit --swap 2 goodness),
// lights.ts:304 sees labels[0].unlabelled === true, treats the already-coloured show as fresh,
// discards recipe.lights.templateColours, records the dropped song's colour back into cue 11,
// and prints "template colour".
//
// Exits 1 while broken, 0 once fixed.
// Run from repo root:
//   node docs/reviews/setlist-controller-402/repro/review-2-untitled-song-1-fresh.mjs

import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';
import { runBuildSetCli } from '../../../../src/set-builder/main.ts';
import { CHURCH_SHOW, startFakeEos } from '../../../../test/fake-eos.ts';
import { startFakeProPresenter } from '../../../../test/fake-propresenter.ts';
import { addWeeklyShow, copySongAs, createWorkspace, GREAT_ARE, lightsPaths, projectFolder, removeWorkspaces, setPath, writeConnectionsConfig } from '../../../../test/set-builder-harness.ts';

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
  const buildArgs = ['grace', 'yes and', 'trust', '--date', DATE, '--library', workspace.library, '--template', workspace.template, '--output-root', workspace.outputRoot, '--set-manifest', workspace.setManifest, '--show-folder', workspace.showFolder];
  const built = await runBuildSetCli(buildArgs, { env });
  assert.equal(built.code, 0, built.stderr);

  // Remove the parenthesized title from Song 1's Count Off locator, a documented Live form (built-set.ts:10).
  const alsPath = setPath(workspace, DATE);
  const xml = gunzipSync(await readFile(alsPath)).toString('utf8');
  const untitled = xml.replace('1 - Count Off (This Is Amazing Grace)', '1 - Count Off');
  assert.notEqual(untitled, xml, 'expected Song 1 Count Off locator');
  await writeFile(alsPath, gzipSync(untitled));

  pro.serveNovember12();
  eos.setShow(CHURCH_SHOW);
  eos.setLevels(LEVELS);
  eos.setShowPath(await addWeeklyShow(workspace, DATE, '2026-11-10 10-00-00', 'weekly-show'));
  const config = await writeConnectionsConfig(workspace, eos.port, pro.port);
  const template11 = colours(eos, '11');

  const first = await runBuildSetCli(['--lights', '--date', DATE, ...lightsPaths(workspace, config)], { env });
  assert.equal(first.code, 0, first.stderr);
  await writeFile(eos.showPath(), 'saved-1');
  const droppedSongColour = colours(eos, '11');
  assert.notDeepEqual(droppedSongColour, template11, 'cue 11 should hold Song 2 picture colour after Run 1');

  const swapped = await runBuildSetCli(['edit', projectFolder(workspace, DATE), '--swap', '2', 'goodness'], { env });
  assert.equal(swapped.code, 0, swapped.stderr);
  const line2 = swapped.stdout.split('\n').find((line) => line.startsWith('2. Goodness of God  cue 1/11'));
  console.log('Song 2 lights line:', line2);
  console.log('cue 11 after swap:', JSON.stringify(colours(eos, '11')));
  console.log('expected template:', JSON.stringify(template11));
  assert.deepEqual(colours(eos, '11'), template11, 'cue 11 should restore template colour, not keep the dropped song colour');
} finally {
  await eos.close();
  await pro.close();
  await removeWorkspaces();
}
