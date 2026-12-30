import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FakeRig } from './fake-launchctl.ts';

// A fake sops, first on a command's PATH, so no test runs the real one, decrypts the secrets repo or asks for a key.
// Each run appends one line to the record: the folder it ran in, then its arguments, each on its own line after a tab.
// exec-env <file> <command> treats <file> as the decrypted dotenv text: it exports each NAME=value line of it, a fixed
// environment, and runs <command> through sh, as sops exec-env does. encrypt copies its stdin to the path --output names,
// from the folder it ran in, so a test reads the text it was given there.
const FAKE_SOPS = `#!/bin/bash
{ printf '%s' "$PWD"; for ARG in "$@"; do printf '\\t%s' "$ARG"; done; printf '\\n'; } >> "$FAKE_SOPS_RECORD"
case "$1" in
  exec-env)
    while IFS= read -r LINE || [[ -n "$LINE" ]]; do
      if [[ "$LINE" == *=* ]]; then export "$LINE"; fi
    done < "$2"
    exec /bin/sh -c "$3" ;;
  encrypt)
    shift
    while [[ $# -gt 0 ]]; do
      if [[ "$1" == "--output" ]]; then OUTPUT="$2"; shift; fi
      shift
    done
    cat > "$OUTPUT" ;;
  *)
    echo "fake sops: no $1" >&2
    exit 2 ;;
esac
`;

export type FakeSops = {
  // The folder holding the fake, to put first on PATH.
  bin: string;
  // Each run's folder and arguments, in order.
  runs: () => Promise<{ cwd: string; args: string[] }[]>;
  // FAKE_SOPS_RECORD, for the command's environment.
  env: NodeJS.ProcessEnv;
};

// The fake in a folder of its own under `folder`.
export async function fakeSops(folder: string): Promise<FakeSops> {
  const bin = join(folder, 'sops-bin');
  await mkdir(bin, { recursive: true });
  await writeFile(join(bin, 'sops'), FAKE_SOPS);
  await chmod(join(bin, 'sops'), 0o755);
  const record = join(folder, 'sops-record');
  await writeFile(record, '');
  return {
    bin,
    env: { FAKE_SOPS_RECORD: record },
    runs: async () =>
      (await readFile(record, 'utf8'))
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          const [cwd, ...args] = line.split('\t');
          return { cwd: cwd!, args };
        }),
  };
}

// Values no output may hold.
export const LEADER = '0f1e2d3c4b5a69788796a5b4c3d2e1f0';
export const PRODUCER = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
export const CLIENT_ID = 'client-id-5e7a9c';
export const PCO_SECRET = 'pco-secret-3b8d1f';
export const VALUES = [LEADER, PRODUCER, CLIENT_ID, PCO_SECRET];

export const support = (rig: FakeRig) => join(rig.home, 'Library/Application Support/setlist-controller');
export const leaderFile = (rig: FakeRig) => join(support(rig), 'leader-secret');
export const producerFile = (rig: FakeRig) => join(support(rig), 'producer-secret');
export const tokenFile = (rig: FakeRig) => join(rig.home, '.config/setlist-controller/pco.env');
export const sopsFile = (envs: string) => join(envs, 'setlist-controller/local.env');
