import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const REPO_ROOT = resolve(import.meta.dirname, '../../../..');
const tempDir = mkdtempSync(join(tmpdir(), 'lint-no-cache-repro-'));

try {
  cpSync(join(REPO_ROOT, 'package.json'), join(tempDir, 'package.json'));
  cpSync(join(REPO_ROOT, 'eslint.config.js'), join(tempDir, 'eslint.config.js'));
  cpSync(join(REPO_ROOT, 'scripts'), join(tempDir, 'scripts'), { recursive: true });
  symlinkSync(join(REPO_ROOT, 'node_modules'), join(tempDir, 'node_modules'));

  mkdirSync(join(tempDir, 'src'), { recursive: true });
  writeFileSync(join(tempDir, 'src/probe.ts'), 'export const ok = 1;\n');

  const result = spawnSync('pnpm', ['lint', '--no-cache'], {
    cwd: tempDir,
    encoding: 'utf8',
  });

  if (result.status !== 0) {
    console.error(`FAIL: pnpm lint --no-cache exited ${result.status}`);
    console.error(result.stdout);
    console.error(result.stderr);
    process.exit(1);
  }

  console.log('PASS: pnpm lint --no-cache exited 0');
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
