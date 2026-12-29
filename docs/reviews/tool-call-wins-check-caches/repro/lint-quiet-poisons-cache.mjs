import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const REPO_ROOT = resolve(import.meta.dirname, '../../../..');
const tempDir = mkdtempSync(join(tmpdir(), 'lint-quiet-cache-repro-'));

try {
  cpSync(join(REPO_ROOT, 'package.json'), join(tempDir, 'package.json'));
  cpSync(join(REPO_ROOT, 'eslint.config.js'), join(tempDir, 'eslint.config.js'));
  cpSync(join(REPO_ROOT, 'scripts'), join(tempDir, 'scripts'), { recursive: true });
  symlinkSync(join(REPO_ROOT, 'node_modules'), join(tempDir, 'node_modules'));

  mkdirSync(join(tempDir, 'web/src'), { recursive: true });
  writeFileSync(
    join(tempDir, 'web/src/probe.tsx'),
    [
      "import { useEffect } from 'react';",
      '',
      'export function Probe({ count }: { count: number }) {',
      '  useEffect(() => {',
      '    void count;',
      '  }, []);',
      '  return null;',
      '}',
      '',
    ].join('\n'),
  );

  const run = (args) =>
    spawnSync('pnpm', args, { cwd: tempDir, encoding: 'utf8' });

  const quietRun = run(['lint', '--quiet']);
  if (quietRun.status !== 0) {
    console.error('Unexpected failure on pnpm lint --quiet:', quietRun.stdout, quietRun.stderr);
    process.exit(2);
  }

  const plainRun = run(['lint']);
  const plainOutput = `${plainRun.stdout}${plainRun.stderr}`;
  const hasWarning = plainOutput.includes('react-hooks/exhaustive-deps');

  const maxWarningsRun = run(['lint', '--max-warnings', '0']);
  const maxWarningsFailed = maxWarningsRun.status !== 0;

  if (!hasWarning || !maxWarningsFailed) {
    console.error('FAIL: pnpm lint --quiet poisoned dist/.eslintcache');
    console.error(`  plain pnpm lint reported react-hooks/exhaustive-deps: ${hasWarning}`);
    console.error(`  pnpm lint --max-warnings 0 exited with status: ${maxWarningsRun.status} (expected non-zero)`);
    process.exit(1);
  }

  console.log('PASS: plain pnpm lint and --max-warnings 0 still report warnings after pnpm lint --quiet');
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
