import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { link, mkdir, readFile, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { tokenValues } from '../set-builder/plan-reader.ts';
import { secretPaths, SECRET_NAMES, validate } from './secrets.ts';

// pnpm secrets:seed: the one-time move of the three secrets this Mac holds today into setlist-controller/local.env in the
// maintainer's secrets repo, which SOPS_ENV_DIR names or which is cloned at ~/.config/sops/envs. It reads the leader and
// producer secrets from the app support folder and the token file with the build's own reader, checks the four values
// with the install's own rules, and pipes them as dotenv text to sops encrypt, run from the secrets repo's root so its
// creation rule matches the file. No value is typed, shown, or passed as an argument. It never replaces the file, not even
// one made while sops runs. It takes no argument, so --help and a mistyped one seed nothing.

const RELATIVE = 'setlist-controller/local.env';

const USAGE = `Usage: pnpm secrets:seed

Reads the leader secret, the producer secret and the Planning Center token file this Mac holds, and writes them encrypted
to a new ${RELATIVE} in the secrets repo, the folder SOPS_ENV_DIR names or ~/.config/sops/envs. Run it once. It refuses
when the file exists. It takes no arguments.`;

function fail(message: string, code = 1): never {
  console.error(message);
  process.exit(code);
}

// pnpm hands on the -- that separates its own arguments from the script's.
const args = process.argv.slice(process.argv[2] === '--' ? 3 : 2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(USAGE);
  process.exit(0);
}
// The argument itself is not printed, since it could be a value typed by mistake.
if (args.length > 0) fail(`The seed takes no arguments, so nothing was seeded.\n\n${USAGE}`, 2);

const root = process.env.SOPS_ENV_DIR || join(homedir(), '.config', 'sops', 'envs');
if (!statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
  fail(`There is no secrets repo at ${root}, so nothing was seeded. Clone it there, or set SOPS_ENV_DIR to its folder, and run this again.`);
}
const target = join(root, RELATIVE);
const exists = `${target} exists already, and the seed never replaces it. Change a value with sops edit from ${root} instead.`;
if (existsSync(target)) fail(exists);

const paths = secretPaths();
const read = (path: string) => readFile(path, 'utf8').catch(() => undefined);

const env: Partial<Record<string, string>> = {};
for (const [name, path] of [['LEADER_SECRET', paths.leader], ['PRODUCER_SECRET', paths.producer]] as const) {
  const text = await read(path);
  if (text === undefined) fail(`Cannot read ${path}, so there is no ${name} to seed, and nothing was seeded.`);
  env[name] = text.trim();
}
const token = await read(paths.token);
if (token === undefined) fail(`Cannot read the Planning Center token file ${paths.token}, so nothing was seeded.`);
const values = tokenValues(token);
for (const name of ['PCO_CLIENT_ID', 'PCO_SECRET'] as const) {
  const value = values.get(name);
  if (!value) fail(`The Planning Center token file ${paths.token} has no ${name}, so nothing was seeded.`);
  env[name] = value;
}

const checked = validate(env);
if (!checked.ok) fail(`${checked.problem} The install would refuse it, so nothing was seeded.`);
const { secrets } = checked;

await mkdir(dirname(target), { recursive: true });
// sops replaces the file --output names, so it writes the encrypted text to a temporary file beside the target. A link
// then puts it in place, which fails where a rename would replace a file made in the meantime.
const encrypted = `${RELATIVE}.${process.pid}.${randomBytes(4).toString('hex')}`;
const sops = spawn('sops', ['encrypt', '--filename-override', RELATIVE, '--input-type', 'dotenv', '--output-type', 'dotenv', '--output', encrypted], {
  cwd: root,
  stdio: ['pipe', 'inherit', 'inherit'],
});
const code = await new Promise<number>((resolve) => {
  sops.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') fail('sops is not on PATH, so nothing was seeded. Install sops, and run this again.');
    fail(`Could not run sops: ${error.message}. Nothing was seeded.`);
  });
  sops.on('close', (exit) => resolve(exit ?? 1));
  sops.stdin.on('error', () => {});
  sops.stdin.end(SECRET_NAMES.map((name) => `${name}=${secrets[name]}\n`).join(''));
});
const linkError = code === 0 ? await link(join(root, encrypted), target).then(() => undefined, (error: NodeJS.ErrnoException) => error) : undefined;
await rm(join(root, encrypted), { force: true }).catch((error: Error) => {
  const [what, remedy] = code === 0 && !linkError ? ['a second encrypted copy', 'Delete it by hand.'] : ['which sops may have left', 'Delete it by hand if it is there.'];
  console.error(`Could not delete ${join(root, encrypted)}, ${what}: ${error.message}. ${remedy}`);
});
if (code !== 0) fail(`sops encrypt failed, so ${target} was not written.`, code);
if (linkError?.code === 'EEXIST') fail(exists);
if (linkError) fail(`Could not write ${target}: ${linkError.message}. Nothing was seeded.`);
console.log(`Wrote ${target}. Commit it in ${root}, push, and run the install script.`);
