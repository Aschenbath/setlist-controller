// Repro for setlist-controller#402 adversarial review (Finding 4):
// main.ts passes recipe.lights.templateColours into lightsStep even when --show-folder points at
// a different show folder than the one recorded in set-recipe.json. Running --lights against a
// second show folder whose weekly show is already labelled overwrites a no-picture song cue with
// the first show folder's template colours under the name "template colour".
//
// Exits 1 while broken, 0 once fixed.
// Run from repo root:
//   node docs/reviews/setlist-controller-402/repro/review-2-show-folder-template-colours.mjs

import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runBuildSetCli } from '../../../../src/set-builder/main.ts';
import { CHURCH_SHOW, startFakeEos } from '../../../../test/fake-eos.ts';
import { startFakeProPresenter } from '../../../../test/fake-propresenter.ts';
import { addWeeklyShow, copySongAs, createWorkspace, GREAT_ARE, lightsPaths, removeWorkspaces, writeConnectionsConfig } from '../../../../test/set-builder-harness.ts';

const SIX = [1, 2, 3, 16, 17, 18];
const FRONT = [2.5, 0, 100];
const BACK = [50.5, 50.75, 100];
const T_OTHER = [12, 34, 56];
const each = (channels, levels) => Object.fromEntries(channels.map((c) => [c, levels]));
const LEVELS_1 = {
  '0.5': { ...each([1, 2, 3], { intensity: 0, colour: FRONT }), ...each([16, 17, 18], { intensity: 30, colour: BACK }) },
  '1': { ...each([1, 2, 3], { intensity: 62 }), ...each([16, 17, 18], { intensity: 63 }) },
  '11': { ...each([1, 2, 3], { intensity: 70 }), ...each([16, 17, 18], { intensity: 71 }) },
  '22': { ...each([1, 2, 3], { intensity: 80 }), ...each([16, 17, 18], { intensity: 81 }) },
  '35': { 1: { intensity: 0 }, 16: { intensity: 0 }, 17: { intensity: 59 }, 18: { intensity: 71 } },
};
const DATE = '2026-11-15';
const colours = (eos, cue) => SIX.map((c) => eos.levels()[cue]?.[c]?.colour);

const workspace = await createWorkspace();
const eos1 = await startFakeEos();
const eos2 = await startFakeEos();
const pro = await startFakeProPresenter();
try {
  await copySongAs(workspace, GREAT_ARE, 'Yes and Amen-Housefires-D-72.00bpm');
  const env = { HOME: workspace.dir, EOS_TIMEOUT_MS: '10000', EOS_SETTLE_MS: '0', EOS_KEY_GAP_MS: '0', PROPRESENTER_TIMEOUT_MS: '2000', PROPRESENTER_AGAIN_MS: '0' };
  const buildArgs = ['grace', 'yes and', 'trust', '--date', DATE, '--library', workspace.library, '--template', workspace.template, '--output-root', workspace.outputRoot, '--set-manifest', workspace.setManifest, '--show-folder', workspace.showFolder];
  assert.equal((await runBuildSetCli(buildArgs, { env })).code, 0);

  pro.serveNovember12();
  eos1.setShow(CHURCH_SHOW);
  eos1.setLevels(LEVELS_1);
  eos1.setShowPath(await addWeeklyShow(workspace, DATE, '2026-11-10 10-00-00', 'weekly-show-1'));
  const cfg1 = await writeConnectionsConfig(workspace, eos1.port, pro.port);
  assert.equal((await runBuildSetCli(['--lights', '--date', DATE, ...lightsPaths(workspace, cfg1)], { env })).code, 0);
  await writeFile(eos1.showPath(), 'saved-1');

  // Second show folder with a different template colour and an already-labelled weekly show.
  const showFolder2 = join(workspace.dir, 'ETC-other');
  const weekly2 = await addWeeklyShow({ ...workspace, showFolder: showFolder2 }, DATE, '2026-11-10 12-00-00', 'weekly-show-2');
  eos2.setShow([
    { number: '0.5', label: 'Walk-in' },
    { number: '1', label: 'This Is Amazing Grace' },
    { number: '11', label: 'Yes and Amen' },
    { number: '22', label: 'Trust In God' },
    { number: '35', label: 'Closing' },
  ]);
  eos2.setLevels({
    '0.5': each(SIX, { intensity: 0, colour: T_OTHER }),
    '1': each(SIX, { intensity: 62, colour: [80, 20, 20] }),
    '11': each(SIX, { intensity: 70, colour: [20, 80, 20] }),
    '22': each(SIX, { intensity: 80, colour: T_OTHER }),
    '35': each(SIX, { intensity: 50, colour: T_OTHER }),
  });
  eos2.setShowPath(weekly2);
  const cfg2 = await writeConnectionsConfig(workspace, eos2.port, pro.port);

  const res = await runBuildSetCli(['--lights', '--date', DATE, '--output-root', workspace.outputRoot, '--show-folder', showFolder2, '--connections-config', cfg2], { env });
  assert.equal(res.code, 0, res.stderr);
  const line3 = res.stdout.split('\n').find((line) => line.startsWith('3. Trust In God  cue 1/22'));
  console.log('Show folder 2 Song 3 line:', line3);
  console.log('cue 22 colours:', JSON.stringify(colours(eos2, '22')));
  assert.match(line3 ?? '', /colour kept, the template's is not known/, 'must not apply templateColours recorded for another show folder');
  assert.deepEqual(colours(eos2, '22'), SIX.map(() => T_OTHER), 'cue 22 should not be overwritten with the first show folder template colour');
} finally {
  await eos1.close();
  await eos2.close();
  await pro.close();
  await removeWorkspaces();
}
