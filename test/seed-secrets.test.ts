import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { chmod, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fakeRig, type FakeRig } from './fake-launchctl.ts';
import { fakeSops, type FakeSops } from './fake-sops.ts';
import { runScript } from './package-script.ts';

// pnpm secrets:seed, the one-time move of the three secrets the Mac holds today into the SOPS file, run as a child
// process with HOME and SOPS_ENV_DIR on folders under the rig and the fake sops first on PATH, so it never reads the real
// secrets or the real secrets repo, and never runs the real sops. The fake's encrypt copies its stdin to the --output
// path, so the "SOPS file" it leaves holds the dotenv text the command piped.

// Values no output may hold.
const LEADER = '0f1e2d3c4b5a69788796a5b4c3d2e1f0';
const PRODUCER = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const CLIENT_ID = 'client-id-5e7a9c';
const PCO_SECRET = 'pco-secret-3b8d1f';
const VALUES = [LEADER, PRODUCER, CLIENT_ID, PCO_SECRET];

type Setup = { rig: FakeRig; sops: FakeSops; envs: string; env: NodeJS.ProcessEnv };

describe('the seed command', () => {
  const support = (rig: FakeRig) => join(rig.home, 'Library/Application Support/setlist-controller');
  const leaderFile = (rig: FakeRig) => join(support(rig), 'leader-secret');
  const producerFile = (rig: FakeRig) => join(support(rig), 'producer-secret');
  const tokenFile = (rig: FakeRig) => join(rig.home, '.config/setlist-controller/pco.env');
  const sopsFile = (envs: string) => join(envs, 'setlist-controller/local.env');

  // A Mac with today's three files, as the server and Nick made them, and an empty clone of the secrets repo.
  async function setUp(onTestFinished: Parameters<typeof fakeRig>[0]): Promise<Setup> {
    const rig = await fakeRig(onTestFinished, 'seed-secrets');
    const sops = await fakeSops(dirname(rig.home));
    const envs = join(dirname(rig.home), 'envs');
    await mkdir(envs);
    await mkdir(support(rig), { recursive: true });
    await writeFile(leaderFile(rig), `${LEADER}\n`, { mode: 0o600 });
    await writeFile(producerFile(rig), `${PRODUCER}\n`, { mode: 0o600 });
    await mkdir(dirname(tokenFile(rig)), { recursive: true });
    await writeFile(tokenFile(rig), `# Planning Center\nexport PCO_CLIENT_ID="${CLIENT_ID}"\nPCO_SECRET=${PCO_SECRET}\n`);
    await chmod(tokenFile(rig), 0o600);
    const env = { HOME: rig.home, SOPS_ENV_DIR: envs, PATH: `${sops.bin}:/usr/bin:/bin`, PCO_ENV: undefined, ...sops.env };
    return { rig, sops, envs, env };
  }

  async function seed({ env, rig }: Setup, extra: NodeJS.ProcessEnv = {}, args: string[] = []) {
    const result = await runScript('secrets:seed', args, { env: { ...env, ...extra } });
    const held = [leaderFile(rig), producerFile(rig)].filter((file) => existsSync(file)).map((file) => readFileSync(file, 'utf8').trim()).filter((value) => value.length >= 8);
    for (const value of [...VALUES, ...held]) {
      expect(result.stdout).not.toContain(value);
      expect(result.stderr).not.toContain(value);
    }
    return result;
  }

  it('refuses to replace a SOPS file that exists, naming it, and runs no sops', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await mkdir(dirname(sopsFile(setup.envs)));
    await writeFile(sopsFile(setup.envs), 'the encrypted file\n');

    const result = await seed(setup);

    expect(result.code).toBe(1);
    expect(result.stderr).toBe(`${sopsFile(setup.envs)} exists already, and the seed never replaces it. Change a value with sops edit from ${setup.envs} instead.\n`);
    expect(result.stdout).toBe('');
    expect(await readFile(sopsFile(setup.envs), 'utf8')).toBe('the encrypted file\n');
    expect(await setup.sops.runs()).toEqual([]);
  });

  it('pipes the four names as dotenv text to one sops encrypt, run from the secrets repo root, with no value an argument, and prints the file it wrote', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);

    const result = await seed(setup);

    expect(result.stderr).toBe('');
    expect(result.code).toBe(0);
    expect(result.stdout).toBe(`Wrote ${sopsFile(setup.envs)}. Commit it in ${setup.envs}, push, and run the install script.\n`);
    expect(await setup.sops.runs()).toEqual([
      {
        cwd: setup.envs,
        args: ['encrypt', '--filename-override', 'setlist-controller/local.env', '--input-type', 'dotenv', '--output-type', 'dotenv', '--output', expect.stringMatching(/^setlist-controller\/local\.env\.\d+\.[0-9a-f]{8}$/)],
      },
    ]);
    expect(await readdir(dirname(sopsFile(setup.envs)))).toEqual(['local.env']);
    // What the fake copied from its stdin.
    expect(await readFile(sopsFile(setup.envs), 'utf8')).toBe(
      'LEADER_SECRET=0f1e2d3c4b5a69788796a5b4c3d2e1f0\nPRODUCER_SECRET=a1b2c3d4e5f60718293a4b5c6d7e8f90\nPCO_CLIENT_ID=client-id-5e7a9c\nPCO_SECRET=pco-secret-3b8d1f\n',
    );
  });

  // Each source missing or not one the install would take. Each fails naming it, runs no sops and writes no file.
  const BAD: { case: string; change: (rig: FakeRig) => Promise<void>; says: (rig: FakeRig) => string }[] = [
    { case: 'no leader secret file', change: (rig) => rm(leaderFile(rig)), says: (rig) => `Cannot read ${leaderFile(rig)}, so there is no LEADER_SECRET to seed` },
    { case: 'no producer secret file', change: (rig) => rm(producerFile(rig)), says: (rig) => `Cannot read ${producerFile(rig)}, so there is no PRODUCER_SECRET to seed` },
    { case: 'a leader secret that is not 32 lowercase hex', change: (rig) => writeFile(leaderFile(rig), 'cut short\n'), says: () => 'LEADER_SECRET is not 32 lowercase hex characters.' },
    { case: 'an empty producer secret', change: (rig) => writeFile(producerFile(rig), '\n'), says: () => 'PRODUCER_SECRET is missing or empty.' },
    { case: 'no token file', change: (rig) => rm(tokenFile(rig)), says: (rig) => `Cannot read the Planning Center token file ${tokenFile(rig)}` },
    { case: 'a token file with no PCO_CLIENT_ID', change: (rig) => writeFile(tokenFile(rig), `PCO_SECRET=${PCO_SECRET}\n`), says: (rig) => `The Planning Center token file ${tokenFile(rig)} has no PCO_CLIENT_ID` },
    { case: 'a token file with an empty PCO_SECRET', change: (rig) => writeFile(tokenFile(rig), `PCO_CLIENT_ID=${CLIENT_ID}\nPCO_SECRET=\n`), says: (rig) => `The Planning Center token file ${tokenFile(rig)} has no PCO_SECRET` },
  ];

  it.for(BAD)('fails on $case, naming it, with no sops run and no file written', async (bad, { onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    await bad.change(setup.rig);

    const result = await seed(setup);

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(bad.says(setup.rig));
    expect(result.stderr).toContain('nothing was seeded');
    expect(result.stdout).toBe('');
    expect(await setup.sops.runs()).toEqual([]);
    expect(await readdir(setup.envs)).toEqual([]);
  });

  it('fails with a line that says so when sops is not on PATH, and writes no SOPS file', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);

    const result = await seed(setup, { PATH: '/usr/bin:/bin' });

    expect(result.code).toBe(1);
    expect(result.stderr).toBe('sops is not on PATH, so nothing was seeded. Install sops, and run this again.\n');
    expect(result.stdout).toBe('');
    expect(await readdir(join(setup.envs, 'setlist-controller')).catch(() => [])).toEqual([]);
  });

  it("fails with sops's own exit code when sops encrypt fails, naming the file it did not write", async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    // A failing sops of its own, first on PATH.
    const failing = join(dirname(setup.rig.home), 'failing-sops');
    await mkdir(failing);
    await writeFile(join(failing, 'sops'), '#!/bin/sh\ncat >/dev/null\necho "no matching creation rules found" >&2\nexit 7\n', { mode: 0o755 });

    const result = await seed(setup, { PATH: `${failing}:/usr/bin:/bin` });

    expect(result.code).toBe(7);
    expect(result.stderr).toBe(`no matching creation rules found\nsops encrypt failed, so ${sopsFile(setup.envs)} was not written.\n`);
  });

  it('fails naming the secrets repo folder when there is none, under SOPS_ENV_DIR or at the default path under HOME', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    const gone = join(dirname(setup.rig.home), 'no-envs');
    const defaultRoot = join(setup.rig.home, '.config/sops/envs');

    for (const [extra, root] of [[{ SOPS_ENV_DIR: gone }, gone], [{ SOPS_ENV_DIR: undefined }, defaultRoot]] as const) {
      const result = await seed(setup, extra);

      expect(result.code).toBe(1);
      expect(result.stderr).toBe(`There is no secrets repo at ${root}, so nothing was seeded. Clone it there, or set SOPS_ENV_DIR to its folder, and run this again.\n`);
    }
    expect(await setup.sops.runs()).toEqual([]);
  });

  it('refuses to replace a SOPS file made while sops ran, and leaves no other file', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    // A sops that makes the SOPS file, as another seed or a hand would, before it encrypts.
    const racing = join(dirname(setup.rig.home), 'racing-sops');
    await mkdir(racing);
    await writeFile(join(racing, 'sops'), `#!/bin/sh\necho 'made in between' > '${sopsFile(setup.envs)}'\nexec '${join(setup.sops.bin, 'sops')}' "$@"\n`, { mode: 0o755 });

    const result = await seed(setup, { PATH: `${racing}:${setup.env.PATH ?? ''}` });

    expect(await readFile(sopsFile(setup.envs), 'utf8')).toBe('made in between\n');
    expect(await readdir(dirname(sopsFile(setup.envs)))).toEqual(['local.env']);
    expect(result.code).toBe(1);
    expect(result.stderr).toBe(`${sopsFile(setup.envs)} exists already, and the seed never replaces it. Change a value with sops edit from ${setup.envs} instead.\n`);
    expect(result.stdout).toBe('');
  });

  // A sops of its own, first on PATH, that reads its stdin, then runs `body` with the --output path in $OUT.
  async function sopsThat(setup: Setup, body: string): Promise<NodeJS.ProcessEnv> {
    const bin = join(dirname(setup.rig.home), 'other-sops');
    await mkdir(bin);
    await writeFile(join(bin, 'sops'), `#!/bin/bash\ncat >/dev/null\nOUT="\${@: -1}"\n${body}\n`, { mode: 0o755 });
    return { PATH: `${bin}:/usr/bin:/bin` };
  }

  it('leaves no file behind when sops fails after it began to write', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);

    const result = await seed(setup, await sopsThat(setup, 'echo part > "$OUT"\nexit 7'));

    expect(result.code).toBe(7);
    expect(result.stderr).toBe(`sops encrypt failed, so ${sopsFile(setup.envs)} was not written.\n`);
    expect(await readdir(dirname(sopsFile(setup.envs)))).toEqual([]);
  });

  it('fails naming the file when what sops wrote cannot be put in place', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);

    const result = await seed(setup, await sopsThat(setup, 'exit 0'));

    expect(result.code).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr.trim().split('\n')).toHaveLength(1);
    expect(result.stderr).toContain(`Could not write ${sopsFile(setup.envs)}: ENOENT`);
    expect(result.stderr).toContain('Nothing was seeded.');
  });

  it.skipIf(process.platform !== 'darwin')('still says it wrote the file when the temporary one cannot be deleted, and names that one', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    const folder = dirname(sopsFile(setup.envs));
    // An append-only folder, once sops has written: the link is made in it, and nothing can be deleted from it.
    onTestFinished(() => void spawnSync('/usr/bin/chflags', ['nouappend', folder]));

    const result = await seed(setup, await sopsThat(setup, `echo encrypted > "$OUT"\n/usr/bin/chflags uappend '${folder}'`));

    const left = (await readdir(folder)).filter((name) => name !== 'local.env');
    expect(left).toHaveLength(1);
    expect(await readFile(sopsFile(setup.envs), 'utf8')).toBe('encrypted\n');
    expect(result.stderr.trim().split('\n')).toHaveLength(1);
    expect(result.stderr).toContain(`Could not delete ${join(folder, left[0]!)}`);
    expect(result.stdout).toContain(`Wrote ${sopsFile(setup.envs)}.`);
    expect(result.code).toBe(0);
  });

  it('does not claim a second copy when sops wrote none and the folder cannot be entered', async ({ onTestFinished }) => {
    const setup = await setUp(onTestFinished);
    const folder = dirname(sopsFile(setup.envs));
    await mkdir(folder);
    await chmod(folder, 0o600);
    onTestFinished(() => chmod(folder, 0o755));

    const result = await seed(setup, await sopsThat(setup, 'echo encrypted 2>/dev/null > "$OUT" || exit 7'));

    await chmod(folder, 0o755);
    expect(await readdir(folder)).toEqual([]);
    expect(result.code).toBe(7);
    expect(result.stderr).toContain(`sops encrypt failed, so ${sopsFile(setup.envs)} was not written.`);
    expect(result.stderr).toMatch(/Could not delete .*local\.env\.\d+\.[0-9a-f]{8}, which sops may have left: EACCES.*Delete it by hand if it is there\./);
    expect(result.stderr).not.toContain('a second encrypted copy');
  });

  it.for([['--help'], ['-h'], ['--', '--help']])('prints what it does for %j, runs no sops and writes nothing', async (args, { onTestFinished }) => {
    const setup = await setUp(onTestFinished);

    const result = await seed(setup, {}, args);

    expect(await setup.sops.runs()).toEqual([]);
    expect(await readdir(setup.envs)).toEqual([]);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('Usage: pnpm secrets:seed');
    expect(result.stderr).toBe('');
  });

  it.for([['--dry-run'], ['local.env'], ['--help=no'], [LEADER], ['--', '--']])('refuses the argument %j with its usage, runs no sops and writes nothing', async (args, { onTestFinished }) => {
    const setup = await setUp(onTestFinished);

    const result = await seed(setup, {}, args);

    expect(await setup.sops.runs()).toEqual([]);
    expect(await readdir(setup.envs)).toEqual([]);
    expect(result.code).toBe(2);
    expect(result.stderr.split('\n')[0]).toBe('The seed takes no arguments, so nothing was seeded.');
    expect(result.stderr).toContain('Usage: pnpm secrets:seed');
    expect(result.stdout).toBe('');
  });
});
