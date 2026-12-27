import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { chmod, cp, mkdir, readdir, readFile, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fakeRig, REPO_ROOT, type FakeRig } from './fake-launchctl.ts';
import { fakeSops, type FakeSops } from './fake-sops.ts';
import { readToken } from '../src/set-builder/plan-reader.ts';

// scripts/install-secrets.sh, the install script's secrets step, run as install-launcher.sh runs it, from a scratch copy
// of the repository's root beside the rig's home, with HOME there and SOPS_ENV_DIR on a folder beside it, so it never
// reads the real secrets repo or writes under the real ~/Library or ~/.config. The fake sops stands in for the real one:
// the "SOPS file" holds the decrypted dotenv text, which the fake exports before it runs the step's inner command.
// macOS only: the launcher scripts refuse to run anywhere else.
const ROOT_FILES = ['scripts/install-secrets.sh', 'scripts/launcher-common.sh', 'src/install', 'src/server', 'src/shared', 'src/set-builder'];

// Values no output may hold.
const LEADER = '0f1e2d3c4b5a69788796a5b4c3d2e1f0';
const PRODUCER = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const CLIENT_ID = 'client-id-5e7a9c';
const PCO_SECRET = 'pco-secret-3b8d1f';
const VALUES = [LEADER, PRODUCER, CLIENT_ID, PCO_SECRET];
const SOPS_TEXT = `LEADER_SECRET=${LEADER}\nPRODUCER_SECRET=${PRODUCER}\nPCO_CLIENT_ID=${CLIENT_ID}\nPCO_SECRET=${PCO_SECRET}\n`;

type Setup = { rig: FakeRig; root: string; sops: FakeSops; envs: string; env: NodeJS.ProcessEnv };

describe.skipIf(process.platform !== 'darwin')('the secrets step of the install script', () => {
  const support = (rig: FakeRig) => join(rig.home, 'Library/Application Support/setlist-controller');
  const leaderFile = (rig: FakeRig) => join(support(rig), 'leader-secret');
  const producerFile = (rig: FakeRig) => join(support(rig), 'producer-secret');
  const tokenFile = (rig: FakeRig) => join(rig.home, '.config/setlist-controller/pco.env');
  const sopsFile = (envs: string) => join(envs, 'setlist-controller/local.env');

  async function setUp(onTestFinished: Parameters<typeof fakeRig>[0]): Promise<Setup> {
    const rig = await fakeRig(onTestFinished, 'install-secrets');
    const root = join(dirname(rig.home), 'root');
    for (const file of ROOT_FILES) {
      await mkdir(dirname(join(root, file)), { recursive: true });
      await cp(join(REPO_ROOT, file), join(root, file), { recursive: true });
    }
    const sops = await fakeSops(dirname(rig.home));
    const envs = join(dirname(rig.home), 'envs');
    await mkdir(envs);
    const env = { ...rig.env, ...sops.env, PATH: `${sops.bin}:${rig.env.PATH ?? ''}`, SOPS_ENV_DIR: envs };
    return { rig, root, sops, envs, env };
  }

  async function writeSopsFile(envs: string, text = SOPS_TEXT) {
    await mkdir(dirname(sopsFile(envs)), { recursive: true });
    await writeFile(sopsFile(envs), text);
  }

  function step({ root, rig, env, envs }: Setup, extra: NodeJS.ProcessEnv = {}) {
    const result = spawnSync(join(root, 'scripts/install-secrets.sh'), [], { env: { ...env, ...extra }, cwd: rig.home, encoding: 'utf8' });
    const held = existsSync(sopsFile(envs))
      ? readFileSync(sopsFile(envs), 'utf8').split('\n').filter((line) => line.includes('=')).map((line) => line.slice(line.indexOf('=') + 1)).filter((value) => value.length >= 8)
      : [];
    for (const value of [...VALUES, ...held]) {
      expect(result.stdout).not.toContain(value);
      expect(result.stderr).not.toContain(value);
    }
    return result;
  }

  // Every file under the home folder, by path, with its text, so a test can tell nothing was written.
  async function homeFiles(rig: FakeRig) {
    const entries = await readdir(rig.home, { recursive: true, withFileTypes: true });
    const files = entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name));
    return Object.fromEntries(await Promise.all(files.sort().map(async (file) => [file, await readFile(file, 'utf8')] as const)));
  }

  it('prints one line naming the SOPS file it did not find under SOPS_ENV_DIR, runs no sops and writes nothing', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);

    const result = step(setup);

    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`There is no SOPS file at ${sopsFile(setup.envs)}, so the install writes no secrets, and the server keeps the ones it made itself.\n`);
    expect(await setup.sops.runs()).toEqual([]);
    expect(await homeFiles(setup.rig)).toEqual({});
  });

  it('prints the skip line for the default path under HOME when SOPS_ENV_DIR is unset', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);

    const result = step(setup, { SOPS_ENV_DIR: undefined });

    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`There is no SOPS file at ${join(setup.rig.home, '.config/sops/envs/setlist-controller/local.env')}, so the install writes no secrets, and the server keeps the ones it made itself.\n`);
    expect(await setup.sops.runs()).toEqual([]);
    expect(await homeFiles(setup.rig)).toEqual({});
  });

  it('writes the two secrets and the token file, each readable by its owner alone, through one exec-env of the SOPS file, and prints each as changed', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await writeSopsFile(setup.envs);

    const result = step(setup);

    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.stdout.trim().split('\n')).toEqual([
      `Wrote ${leaderFile(setup.rig)}, which changed.`,
      `Wrote ${producerFile(setup.rig)}, which changed.`,
      `Wrote ${tokenFile(setup.rig)}, which changed.`,
    ]);
    expect(await readFile(leaderFile(setup.rig), 'utf8')).toBe(`${LEADER}\n`);
    expect(await readFile(producerFile(setup.rig), 'utf8')).toBe(`${PRODUCER}\n`);
    for (const file of [leaderFile(setup.rig), producerFile(setup.rig), tokenFile(setup.rig)]) {
      expect((await stat(file)).mode & 0o777).toBe(0o600);
    }
    // The build's own reader takes the token file, with the Basic header of the two values.
    expect(await readToken(tokenFile(setup.rig))).toEqual({ ok: true, authorization: `Basic ${Buffer.from('client-id-5e7a9c:pco-secret-3b8d1f').toString('base64')}` });
    const runs = await setup.sops.runs();
    expect(runs).toHaveLength(1);
    expect(runs[0]!.args.slice(0, 2)).toEqual(['exec-env', sopsFile(setup.envs)]);
    expect(runs[0]!.args).toHaveLength(3);
    // Nothing is left beside the files: no temporary file outlives its rename.
    expect(Object.keys(await homeFiles(setup.rig))).toEqual([tokenFile(setup.rig), leaderFile(setup.rig), producerFile(setup.rig)].sort());
  });

  // Each file's bytes, mode and modification time, so a test can tell a file was not touched.
  const filesState = (rig: FakeRig) =>
    Promise.all([leaderFile(rig), producerFile(rig), tokenFile(rig)].map(async (file) => ({ file, text: await readFile(file, 'utf8'), mode: (await stat(file)).mode, mtime: (await stat(file)).mtimeMs })));

  // The files dated an hour back, so a rewrite shows in the modification time.
  async function backdate(rig: FakeRig) {
    const past = new Date(Date.now() - 3_600_000);
    for (const file of [leaderFile(rig), producerFile(rig), tokenFile(rig)]) await utimes(file, past, past);
  }

  it('prints all three as unchanged on a second run, and leaves their bytes and times alone', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await writeSopsFile(setup.envs);
    expect(step(setup).status).toBe(0);
    await backdate(setup.rig);
    const before = await filesState(setup.rig);

    const again = step(setup);

    expect(again.stderr).toBe('');
    expect(again.status).toBe(0);
    expect(again.stdout.trim().split('\n')).toEqual([
      `Kept ${leaderFile(setup.rig)}, which is unchanged.`,
      `Kept ${producerFile(setup.rig)}, which is unchanged.`,
      `Kept ${tokenFile(setup.rig)}, which is unchanged.`,
    ]);
    expect(await filesState(setup.rig)).toEqual(before);
  });

  it('prints only the leader secret as changed when only its value changed', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await writeSopsFile(setup.envs);
    expect(step(setup).status).toBe(0);
    const newLeader = '9999aaaabbbbccccddddeeeeffff0000';
    await writeSopsFile(setup.envs, SOPS_TEXT.replace(LEADER, newLeader));

    const result = step(setup);

    expect(result.status).toBe(0);
    expect(result.stdout).not.toContain(newLeader);
    expect(result.stdout.trim().split('\n')).toEqual([
      `Wrote ${leaderFile(setup.rig)}, which changed.`,
      `Kept ${producerFile(setup.rig)}, which is unchanged.`,
      `Kept ${tokenFile(setup.rig)}, which is unchanged.`,
    ]);
    expect(await readFile(leaderFile(setup.rig), 'utf8')).toBe(`${newLeader}\n`);
  });

  it('keeps a token file laid out by hand that holds the same values, owner-only, and rewrites one the group can read', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await writeSopsFile(setup.envs);
    expect(step(setup).status).toBe(0);
    const byHand = `# Planning Center, made by hand\nexport PCO_CLIENT_ID="${CLIENT_ID}"\nPCO_SECRET='${PCO_SECRET}' # the secret\n`;
    await writeFile(tokenFile(setup.rig), byHand);

    const kept = step(setup);

    expect(kept.status).toBe(0);
    expect(kept.stdout).toContain(`Kept ${tokenFile(setup.rig)}, which is unchanged.`);
    expect(await readFile(tokenFile(setup.rig), 'utf8')).toBe(byHand);

    await chmod(tokenFile(setup.rig), 0o644);
    const rewritten = step(setup);

    expect(rewritten.status).toBe(0);
    expect(rewritten.stdout).toContain(`Wrote ${tokenFile(setup.rig)}, which changed.`);
    expect((await stat(tokenFile(setup.rig))).mode & 0o777).toBe(0o600);
    expect(await readToken(tokenFile(setup.rig))).toEqual({ ok: true, authorization: `Basic ${Buffer.from('client-id-5e7a9c:pco-secret-3b8d1f').toString('base64')}` });
  });

  // A SOPS file with each name in turn left out, or empty, and with a secret that is not 32 lowercase hex characters, or a
  // token value the token file would change. Each fails naming the name, and leaves the files from an earlier run alone.
  const BAD = [
    ...['LEADER_SECRET', 'PRODUCER_SECRET', 'PCO_CLIENT_ID', 'PCO_SECRET'].flatMap((name) => [
      { name, case: 'missing', text: SOPS_TEXT.split('\n').filter((line) => !line.startsWith(`${name}=`)).join('\n'), problem: `${name} is missing or empty.` },
      { name, case: 'empty', text: SOPS_TEXT.replace(new RegExp(`^${name}=.*$`, 'm'), `${name}=`), problem: `${name} is missing or empty.` },
    ]),
    { name: 'LEADER_SECRET', case: 'upper-case hex', text: SOPS_TEXT.replace(LEADER, LEADER.toUpperCase()), problem: 'LEADER_SECRET is not 32 lowercase hex characters.' },
    { name: 'PRODUCER_SECRET', case: '31 characters', text: SOPS_TEXT.replace(PRODUCER, PRODUCER.slice(1)), problem: 'PRODUCER_SECRET is not 32 lowercase hex characters.' },
    { name: 'PCO_SECRET', case: 'a # after a space', text: SOPS_TEXT.replace(PCO_SECRET, `${PCO_SECRET} #x`), problem: 'PCO_SECRET holds a character' },
  ];

  it.for(BAD)('fails on $name $case, naming it, before any file is written', async (bad, { onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await writeSopsFile(setup.envs);
    expect(step(setup).status).toBe(0);
    await backdate(setup.rig);
    const before = await filesState(setup.rig);
    await writeSopsFile(setup.envs, bad.text.replace(LEADER, '1111222233334444555566667777aaaa'));

    const result = step(setup);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(bad.problem);
    expect(result.stderr).toContain('No secret was written.');
    expect(result.stdout).toBe('');
    expect(await filesState(setup.rig)).toEqual(before);
  });

  it('fails with nothing written on a first run with a bad value, when no file exists yet', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await writeSopsFile(setup.envs, SOPS_TEXT.replace(/^PCO_SECRET=.*$/m, ''));

    const result = step(setup);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('PCO_SECRET is missing or empty.');
    expect(await homeFiles(setup.rig)).toEqual({});
  });

  it('fails with a line that says so when the SOPS file exists and sops is not on PATH, and writes nothing', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await writeSopsFile(setup.envs);
    // node alone, linked into a folder of its own, and the system's own folders, where no sops is.
    const nodeOnly = join(dirname(setup.rig.home), 'node-only');
    await mkdir(nodeOnly);
    await symlink(process.execPath, join(nodeOnly, 'node'));
    const path = `${nodeOnly}:/usr/bin:/bin:/usr/sbin:/sbin`;
    expect(spawnSync('/bin/sh', ['-c', 'command -v sops'], { env: { PATH: path } }).status).not.toBe(0);

    const result = step(setup, { PATH: path });

    expect(result.status).toBe(1);
    expect(result.stderr).toBe(`${sopsFile(setup.envs)} exists, but sops is not on PATH, so no secret was written. Nothing else was installed, and the server still runs as it did. Install sops, and run this again.\n`);
    expect(result.stdout).toBe('');
    expect(await setup.sops.runs()).toEqual([]);
    expect(await homeFiles(setup.rig)).toEqual({});
  });

  // sops exec-env hands its command the installing shell's own environment with the file's names over it, so a name the
  // file lacks would arrive with the shell's value. (setlist-controller#254)
  it.for(['LEADER_SECRET', 'PRODUCER_SECRET', 'PCO_CLIENT_ID', 'PCO_SECRET'])('fails on %s missing from the SOPS file when the installing shell exports it, and writes nothing', async (name, { onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await writeSopsFile(setup.envs, SOPS_TEXT.replace(new RegExp(`^${name}=.*\n`, 'm'), ''));

    const result = step(setup, { [name]: '1111222233334444555566667777aaaa' });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`${name} is missing or empty.`);
    expect(await homeFiles(setup.rig)).toEqual({});
  });

  // A SOPS file with a new value for every file, over the files an earlier run wrote.
  const NEW_LEADER = '1111222233334444555566667777aaaa';
  const NEW_PRODUCER = '8888999900001111222233334444bbbb';
  const newText = (secret: string) => `LEADER_SECRET=${NEW_LEADER}\nPRODUCER_SECRET=${NEW_PRODUCER}\nPCO_CLIENT_ID=client-id-new-1\nPCO_SECRET=${secret}\n`;

  it('fails with one line naming the file, and replaces none, when the last file cannot be written', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await writeSopsFile(setup.envs);
    expect(step(setup).status).toBe(0);
    await rm(tokenFile(setup.rig));
    await mkdir(tokenFile(setup.rig));
    const before = await homeFiles(setup.rig);
    await writeSopsFile(setup.envs, newText('pco-secret-new-1'));

    const result = step(setup);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe(`Could not write ${tokenFile(setup.rig)}: it is a folder. No secret was written. Nothing else was installed, and the server still runs as it did. Fix that, and run this again.\n`);
    expect(await homeFiles(setup.rig)).toEqual(before);
  });

  it('says which files changed and which did not when a file cannot be replaced after an earlier one was', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await writeSopsFile(setup.envs);
    expect(step(setup).status).toBe(0);
    const before = await homeFiles(setup.rig);
    // The user immutable flag: a file beside it can be made, and a rename over it is refused.
    expect(spawnSync('/usr/bin/chflags', ['uchg', producerFile(setup.rig)]).status).toBe(0);
    onTestFinished(() => void spawnSync('/usr/bin/chflags', ['nouchg', producerFile(setup.rig)]));
    await writeSopsFile(setup.envs, newText('pco-secret-new-1'));

    const result = step(setup);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe(`Wrote ${leaderFile(setup.rig)}, which changed.\n`);
    expect(result.stderr.trim().split('\n')).toHaveLength(1);
    expect(result.stderr).toContain(`Could not write ${producerFile(setup.rig)}: EPERM`);
    expect(result.stderr).toContain(`Changed: ${leaderFile(setup.rig)}. Not changed: ${producerFile(setup.rig)}, ${tokenFile(setup.rig)}.`);
    expect(await homeFiles(setup.rig)).toEqual({ ...before, [leaderFile(setup.rig)]: `${NEW_LEADER}\n` });
  });

  it('counts a file that already held its value among the ones that did not change', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await writeSopsFile(setup.envs);
    expect(step(setup).status).toBe(0);
    expect(spawnSync('/usr/bin/chflags', ['uchg', producerFile(setup.rig)]).status).toBe(0);
    onTestFinished(() => void spawnSync('/usr/bin/chflags', ['nouchg', producerFile(setup.rig)]));
    // Both page secrets change, and the token stays.
    await writeSopsFile(setup.envs, SOPS_TEXT.replace(LEADER, NEW_LEADER).replace(PRODUCER, NEW_PRODUCER));

    const result = step(setup);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`Changed: ${leaderFile(setup.rig)}. Not changed: ${producerFile(setup.rig)}, ${tokenFile(setup.rig)}.`);
  });

  it('leaves no temporary file holding a secret when a write fails part way, as on a full disk', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await writeSopsFile(setup.envs);
    expect(step(setup).status).toBe(0);
    const before = await homeFiles(setup.rig);
    // No file this sops or its command writes may pass 1 KB, so the write of a 2 KB token file stops part way, after the
    // file is made.
    const limited = join(dirname(setup.rig.home), 'limited-sops');
    await mkdir(limited);
    await writeFile(join(limited, 'sops'), `#!/bin/bash\nulimit -f 1\nexec '${join(setup.sops.bin, 'sops')}' "$@"\n`, { mode: 0o755 });
    await writeSopsFile(setup.envs, newText('s'.repeat(2000)));

    // The fake's own record goes nowhere, since on a long checkout path it passes the limit before the command runs.
    const result = step(setup, { PATH: `${limited}:${setup.env.PATH ?? ''}`, FAKE_SOPS_RECORD: '/dev/null' });

    expect(result.status).toBe(1);
    // By name first, so a temporary file left behind shows as itself.
    expect(Object.keys(await homeFiles(setup.rig))).toEqual(Object.keys(before));
    expect(result.stderr).toContain(`Could not write ${tokenFile(setup.rig)}: EFBIG`);
    expect(result.stderr).toContain('No secret was written.');
    expect(await homeFiles(setup.rig)).toEqual(before);
  });

  it('prints one line, with no temporary file to delete, when the folder cannot be entered', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await writeSopsFile(setup.envs);
    expect(step(setup).status).toBe(0);
    const before = await homeFiles(setup.rig);
    // The mode the token file itself takes, set on its folder by mistake.
    await chmod(dirname(tokenFile(setup.rig)), 0o600);
    onTestFinished(() => chmod(dirname(tokenFile(setup.rig)), 0o755));
    await writeSopsFile(setup.envs, newText('pco-secret-new-1'));

    const result = step(setup);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr.trim().split('\n')).toHaveLength(1);
    expect(result.stderr).toContain(`Could not write ${tokenFile(setup.rig)}: EACCES`);
    expect(result.stderr).toContain('No secret was written.');
    await chmod(dirname(tokenFile(setup.rig)), 0o755);
    expect(await homeFiles(setup.rig)).toEqual(before);
  });

  it('names each temporary file it cannot delete, and still deletes the others', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await writeSopsFile(setup.envs);
    expect(step(setup).status).toBe(0);
    // An append-only folder: a file can be made in it, and none can be renamed or deleted.
    expect(spawnSync('/usr/bin/chflags', ['uappend', support(setup.rig)]).status).toBe(0);
    onTestFinished(() => void spawnSync('/usr/bin/chflags', ['nouappend', support(setup.rig)]));
    await writeSopsFile(setup.envs, newText('pco-secret-new-1'));

    const result = step(setup);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    const [problem, ...left] = result.stderr.trim().split('\n');
    expect(problem).toContain(`Could not write ${leaderFile(setup.rig)}: EPERM`);
    expect(problem).toContain('No secret was written.');
    const temporaries = (await readdir(support(setup.rig))).filter((name) => /^(leader|producer)-secret\./.test(name)).sort();
    expect(temporaries).toHaveLength(2);
    expect(left).toHaveLength(2);
    for (const [index, name] of temporaries.entries()) {
      expect(left[index]).toContain(`Could not delete ${join(support(setup.rig), name)}, which holds a secret: EPERM`);
    }
    expect(await readdir(dirname(tokenFile(setup.rig)))).toEqual(['pco.env']);
  });
});
