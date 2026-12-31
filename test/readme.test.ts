import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runScript } from './package-script.ts';
import { REPO_ROOT } from './set-builder-harness.ts';

// The README's section on `pnpm build-set`, kept in step with the usage text the command prints, so a flag added to one
// and not the other fails here.

const SECTION = '## Building the Sunday set';

// The text of the set builder's section in README.md, from its heading to the next one.
async function setBuilderSection(): Promise<string> {
  const text = await readFile(join(REPO_ROOT, 'README.md'), 'utf8');
  const start = text.indexOf(`${SECTION}\n`);
  if (start === -1) return '';
  const end = text.indexOf('\n## ', start + SECTION.length);
  return text.slice(start, end === -1 ? undefined : end);
}

// Every distinct `--flag` the text names, sorted.
const flags = (text: string) => [...new Set(text.match(/--[a-z][a-z-]*/g) ?? [])].toSorted();

describe('the README', () => {
  it('names every flag the usage text names, and no other', async () => {
    // Run with no song, the command prints its usage and stops before it reads or writes anything.
    const usage = await runScript('build-set', []);
    const section = await setBuilderSection();

    expect(usage.code).toBe(2);
    expect(flags(section)).toEqual(flags(usage.stderr.slice(usage.stderr.indexOf('Usage:'))));
  });
});
