import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { startFakeEos } from '../../../../test/fake-eos.ts';
import { startFakeProPresenter } from '../../../../test/fake-propresenter.ts';
import { churchShowWith, each, SIX, TEMPLATE_LEVELS } from '../../../../test/set-builder-lights-harness.ts';
import { addWeeklyShow, copySongAs, createWorkspace, GREAT_ARE, lightsPaths, projectFolder, removeWorkspaces, writeConnectionsConfig } from '../../../../test/set-builder-harness.ts';
import { buildPaths, run } from '../../../../test/set-builder-edit-harness.ts';

const fastEnv = {
  EOS_TIMEOUT_MS: '10000',
  EOS_SETTLE_MS: '0',
  EOS_KEY_GAP_MS: '0',
  PROPRESENTER_TIMEOUT_MS: '2000',
  PROPRESENTER_AGAIN_MS: '0',
};
const DATE = '2026-11-15';
const fakes = [];

async function setup(show, levels) {
  const workspace = await createWorkspace();
  await copySongAs(workspace, GREAT_ARE, 'Yes and Amen-Housefires-D-72.00bpm');
  const built = await run(['trust', 'grace', 'yes and', '--date', DATE, ...buildPaths(workspace)]);
  assert.equal(built.code, 0, built.stderr);
  const eos = await startFakeEos();
  fakes.push(eos);
  const pro = await startFakeProPresenter();
  fakes.push(pro);
  pro.serveNovember12();
  eos.setShow(show);
  eos.setLevels(levels);
  eos.setShowPath(await addWeeklyShow(workspace, DATE, '2026-11-10 10-00-00', 'weekly-show'));
  const config = await writeConnectionsConfig(workspace, eos.port, pro.port);
  const folder = projectFolder(workspace, DATE);
  const colours = (cue) => SIX.map((ch) => eos.levels()[cue][ch].colour);
  const lights = async () => {
    const result = await run(['--lights', '--date', DATE, ...lightsPaths(workspace, config)], fastEnv);
    assert.equal(result.code, 0, result.stderr);
    await writeFile(eos.showPath(), 'saved-show');
  };
  const edit = async (...args) => {
    const result = await run(['edit', folder, ...args], fastEnv);
    assert.equal(result.code, 0, result.stderr);
    await writeFile(eos.showPath(), 'saved-show');
  };
  return { colours, lights, edit };
}

try {
  const failures = [];

  const withOffering = await setup(churchShowWith({}, [{ number: '15', label: 'Offering' }]), TEMPLATE_LEVELS);
  const template22 = withOffering.colours('22');
  await withOffering.lights();
  await withOffering.edit('--drop', '3');
  if (JSON.stringify(withOffering.colours('22')) !== JSON.stringify(template22)) {
    failures.push('cue 22 kept the dropped song colour after --drop 3 when cue 15 (Offering) stood before it');
  }

  const showWithChain = churchShowWith({}, [{ number: '23', label: 'Build' }]).map((cue) => (cue.number === '22' ? { ...cue, follow: 3000 } : cue));
  const withChain = await setup(showWithChain, { ...TEMPLATE_LEVELS, '23': each(SIX, { intensity: 90 }) });
  const template23 = withChain.colours('23');
  await withChain.lights();
  await withChain.edit('--drop', '3');
  if (JSON.stringify(withChain.colours('23')) !== JSON.stringify(template23)) {
    failures.push('cue 23 (Build in Song 3 chain) kept the dropped song colour after --drop 3');
  }

  if (failures.length > 0) {
    for (const failure of failures) console.error('FAIL:', failure);
    process.exitCode = 1;
  } else {
    console.log('PASS: dropped song cue and its chain restored to template colour');
  }
} finally {
  await Promise.all(fakes.map((fake) => fake.close()));
  await removeWorkspaces();
}
