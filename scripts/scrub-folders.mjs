// The folder handling the two scrub scripts share. --raw and --out default to the folders the script names, relative to
// the repository, and a relative path given by hand resolves against the current directory.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

// The raw folder, the names in it, and the output folder. Stops the run when the raw folder holds no .json file.
export function scrubFolders(rawDefault, outDefault) {
  const { values } = parseArgs({ options: { raw: { type: 'string' }, out: { type: 'string' } } });
  const folder = (given, fallback) => (given === undefined ? resolve(import.meta.dirname, '..', fallback) : resolve(given));
  const RAW = folder(values.raw, rawDefault);
  let names = [];
  try {
    names = readdirSync(RAW);
  } catch (error) {
    // A recording that never ran made no folder.
    if (error.code !== 'ENOENT') throw error;
  }
  if (!names.some((name) => name.endsWith('.json'))) {
    console.error(`No recorded responses in ${RAW}. Record them first.`);
    process.exit(1);
  }
  return { RAW, OUT: folder(values.out, outDefault), names };
}

// Replaces every .json file in the output folder with the fixtures, [name, value] pairs. Read and scrub every response
// before this call: --raw and --out can name one folder, directly or through a symlink.
export function replaceFixtures(OUT, fixtures) {
  mkdirSync(OUT, { recursive: true });
  for (const entry of readdirSync(OUT, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.json')) rmSync(join(OUT, entry.name));
  }
  for (const [name, fixture] of fixtures) writeFileSync(join(OUT, name), `${JSON.stringify(fixture, null, 2)}\n`);
}
