// Repro for setlist-controller#402 adversarial review (Finding 3):
// `edit --drop` restores template colour only on cues in `restore`, never on `reset` cues
// separated from the new last song cue by a non-song cue (cue 15 "Prayer"), and never on chain
// cues owned by the dropped song (cue 23 "Build 3"). After `--drop 3`, both cues keep the dropped
// song's picture colour in Eos even though cue 22 was reset back to "Song 3".
//
// Exits 1 while broken, 0 once fixed.
// Run from repo root:
//   node docs/reviews/setlist-controller-402/repro/review-2-drop-non-restore-and-chain.mjs

import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { runBuildSetCli } from '../../../../src/set-builder/main.ts';
import { startFakeEos } from '../../../../test/fake-eos.ts';
import { startFakeProPresenter } from '../../../../test/fake-propresenter.ts';
import { addWeeklyShow, copySongAs, createWorkspace, GREAT_ARE, lightsPaths, projectFolder, removeWorkspaces, writeConnectionsConfig } from '../../../../test/set-builder-harness.ts';

const SIX = [1, 2, 3, 16, 17, 18];
const FRONT = [2.5, 0, 100];
const BACK = [50.5, 50.75, 100];
const each = (channels, levels) => Object.fromEntries(channels.map((c) => [c, levels]));
const SHOW = [
  { number: '0.5', label: 'Walk-in' },
  { number: '1', label: 'Song 1' },
  { number: '11', label: 'Song 2' },
  { number: '15', label: 'Prayer' },
  { number: '22', label: 'Song 3', follow: 3000 },
  { number: '23', label: 'Build 3' },
  { number: '35', label: 'Closing' },
];
const LEVELS = {
  '0.5': { ...each([1, 2, 3], { intensity: 0, colour: FRONT }), ...each([16, 17, 18], { intensity: 30, colour: BACK }) },
  '1': { ...each([1, 2, 3], { intensity: 62 }), ...each([16, 17, 18], { intensity: 63 }) },
  '11': { ...each([1, 2, 3], { intensity: 70 }), ...each([16, 17, 18], { intensity: 71 }) },
  '15': each(SIX, { intensity: 50 }),
  '22': { ...each([1, 2, 3], { intensity: 80 }), ...each([16, 17, 18], { intensity: 81 }) },
  '23': each(SIX, { intensity: 90 }),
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
  eos.setShow(SHOW);
  eos.setLevels(LEVELS);
  eos.setShowPath(await addWeeklyShow(workspace, DATE, '2026-11-10 10-00-00', 'weekly-show'));
  const config = await writeConnectionsConfig(workspace, eos.port, pro.port);
  const template22 = colours(eos, '22');
  const template23 = colours(eos, '23');

  assert.equal((await runBuildSetCli(['--lights', '--date', DATE, ...lightsPaths(workspace, config)], { env })).code, 0);
  await writeFile(eos.showPath(), 'saved-1');
  assert.notDeepEqual(colours(eos, '22'), template22);
  assert.notDeepEqual(colours(eos, '23'), template23);

  const dropped = await runBuildSetCli(['edit', projectFolder(workspace, DATE), '--drop', '3'], { env });
  assert.equal(dropped.code, 0, dropped.stderr);
  console.log('cue 22 label after drop:', eos.cues().find((c) => c.number === '22')?.label);
  console.log('cue 22 matches template?', JSON.stringify(colours(eos, '22')) === JSON.stringify(template22));
  console.log('cue 23 matches template?', JSON.stringify(colours(eos, '23')) === JSON.stringify(template23));
  assert.deepEqual(colours(eos, '22'), template22, 'reset cue 22 should restore its template colour on --drop');
  assert.deepEqual(colours(eos, '23'), template23, 'dropped song chain cue 23 should restore its template colour on --drop');
} finally {
  await eos.close();
  await pro.close();
  await removeWorkspaces();
}
