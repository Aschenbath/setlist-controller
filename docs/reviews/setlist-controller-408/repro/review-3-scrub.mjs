import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'review-408-'));
const script = join(root, 'scrub-pco-fixtures.mjs');
const helper = join(root, 'scrub-folders.mjs');
copyFileSync('scripts/scrub-pco-fixtures.mjs', script);
const source = readFileSync('scripts/scrub-folders.mjs', 'utf8');
const changed = source.replace('resolve(given)', "resolve(import.meta.dirname, given)");
if (source === changed) throw new Error('Unexpected folder resolver');
writeFileSync(helper, changed);
process.on('exit', () => rmSync(root, { recursive: true, force: true }));
export default {
  test: { include: ['test/scrub-pco-fixtures.test.ts'], globalSetup: [], fsModuleCache: false },
  plugins: [{
    name: 'review-scrub',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/test/scrub-pco-fixtures.test.ts')) return;
      if (process.env.OLD) code = execFileSync('git', ['show', process.env.OLD + ':test/scrub-pco-fixtures.test.ts'], { encoding: 'utf8' });
      const result = code.replace("join(REPO_ROOT, 'scripts/scrub-pco-fixtures.mjs')", JSON.stringify(script))
        .replace("join(REPO_ROOT, 'scripts/scrub-folders.mjs')", JSON.stringify(helper));
      if (!result.includes(JSON.stringify(script))) throw new Error('Unexpected script path');
      console.log('Redirected the scrubber to the scratch copy');
      return result;
    },
  }],
};
