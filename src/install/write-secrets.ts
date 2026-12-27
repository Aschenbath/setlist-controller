import { randomBytes } from 'node:crypto';
import { lstat, mkdir, open, readFile, rename, rm, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import { tokenValues } from '../set-builder/plan-reader.ts';
import { secretPaths, tokenText, validate } from './secrets.ts';

// The inner command of the install's secrets step, which scripts/install-secrets.sh runs inside sops exec-env, so the
// four values arrive in its environment and nowhere else. It checks all four before it writes any file, then writes the
// leader secret, the producer secret and the token file where the server and the build read them, each readable by its
// owner alone. It writes every changed file whole to a temporary file beside it before it renames the first one into
// place, so a full disk or a folder it cannot write to replaces no file. A file that already holds its value, readable by
// its owner alone, is left as it is. It prints each file as changed or unchanged, by path, and never a value. On an error
// it says in one line which file it could not write and what did and did not change, and it leaves no temporary file.

const checked = validate(process.env);
if (!checked.ok) {
  console.error(`The SOPS file's ${checked.problem} No secret was written. Nothing else was installed, and the server still runs as it did. Fix the value with sops edit, and run this again.`);
  process.exit(1);
}
const { secrets } = checked;
const paths = secretPaths();

type Target = { path: string; text: string; holds: (text: string) => boolean };
const targets: Target[] = [
  { path: paths.leader, text: `${secrets.LEADER_SECRET}\n`, holds: (text) => text.trim() === secrets.LEADER_SECRET },
  { path: paths.producer, text: `${secrets.PRODUCER_SECRET}\n`, holds: (text) => text.trim() === secrets.PRODUCER_SECRET },
  {
    path: paths.token,
    text: tokenText(secrets),
    // By the values the build's reader takes from it, so a token file laid out by hand with the same values is unchanged.
    holds: (text) => {
      const values = tokenValues(text);
      return values.get('PCO_CLIENT_ID') === secrets.PCO_CLIENT_ID && values.get('PCO_SECRET') === secrets.PCO_SECRET;
    },
  },
];

// The changed files not in place yet, each with its temporary file.
const waiting = new Map<Target, string>();
const placed: string[] = [];
let current = targets[0]!;
try {
  for (current of targets) if (!(await unchanged(current))) await stage(current);
  for (current of targets) {
    const temporary = waiting.get(current);
    if (temporary === undefined) {
      console.log(`Kept ${current.path}, which is unchanged.`);
      continue;
    }
    await rename(temporary, current.path);
    waiting.delete(current);
    placed.push(current.path);
    console.log(`Wrote ${current.path}, which changed.`);
  }
} catch (error) {
  // Only the second loop places a file, so once one is placed, every file still to change is in `waiting`.
  const outcome = placed.length === 0 ? 'No secret was written.' : `Changed: ${placed.join(', ')}. Not changed: ${[...waiting.keys()].map(({ path }) => path).join(', ')}.`;
  console.error(`Could not write ${current.path}: ${messageOf(error)}. ${outcome} Nothing else was installed, and the server still runs as it did. Fix that, and run this again.`);
  process.exitCode = 1;
}
for (const temporary of waiting.values()) {
  await rm(temporary, { force: true }).catch((error: unknown) => {
    console.error(`Could not delete ${temporary}, which holds a secret: ${messageOf(error)}. Delete it by hand.`);
  });
}

// True when the file holds its value and only its owner can read or write it.
async function unchanged({ path, holds }: Target): Promise<boolean> {
  const info = await stat(path).catch(() => undefined);
  if (info === undefined || !info.isFile() || (info.mode & 0o777) !== 0o600) return false;
  return holds(await readFile(path, 'utf8'));
}

// Writes the text to a temporary file beside the file, owner-only, for the rename that puts it in place, so a reader sees
// the old file or the new one, whole. The temporary file is in `waiting` as soon as it exists, so one that a failed
// write leaves part way is deleted too.
async function stage(target: Target): Promise<void> {
  const { path, text } = target;
  // A rename onto a folder fails, and by then an earlier file may be in place.
  if ((await lstat(path).catch(() => undefined))?.isDirectory()) throw new Error('it is a folder');
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.${randomBytes(4).toString('hex')}`;
  const file = await open(temporary, 'wx', 0o600);
  waiting.set(target, temporary);
  try {
    await file.writeFile(text);
  } catch (error) {
    await file.close().catch(() => {});
    throw error;
  }
  await file.close();
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
