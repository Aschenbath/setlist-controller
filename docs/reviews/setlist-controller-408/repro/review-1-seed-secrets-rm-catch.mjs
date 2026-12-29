import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Mutation proof for setlist-controller#408 pre-PR review 1, Finding 1:
// Removes the `.catch(...)` cleanup failure handler in `src/install/seed-secrets.ts`
// and runs `test/seed-secrets.test.ts` against the mutated copy.
// Exits 1 while no test in `test/seed-secrets.test.ts` catches the removed handler (red);
// exits 0 once restored tests fail against the mutated handler (green).

const REPO_ROOT = resolve(import.meta.dirname, '../../../..');
const scratch = mkdtempSync(join(tmpdir(), 'repro-408-seed-secrets-'));

try {
  for (const entry of ['package.json', 'tsconfig.json', 'vitest.config.ts', 'src', 'test']) {
    cpSync(join(REPO_ROOT, entry), join(scratch, entry), { recursive: true });
  }
  symlinkSync(join(REPO_ROOT, 'node_modules'), join(scratch, 'node_modules'));

  const seedFile = join(scratch, 'src/install/seed-secrets.ts');
  const source = readFileSync(seedFile, 'utf8');
  const target = `await rm(join(root, encrypted), { force: true }).catch((error: Error) => {
  const [what, remedy] = code === 0 && !linkError ? ['a second encrypted copy', 'Delete it by hand.'] : ['which sops may have left', 'Delete it by hand if it is there.'];
  console.error(\`Could not delete \${join(root, encrypted)}, \${what}: \${error.message}. \${remedy}\`);
});`;
  if (!source.includes(target)) {
    console.error('Could not locate rm(...).catch(...) block in src/install/seed-secrets.ts');
    process.exit(2);
  }
  writeFileSync(seedFile, source.replace(target, 'await rm(join(root, encrypted), { force: true });'));

  const result = spawnSync(join(scratch, 'node_modules/.bin/vitest'), ['run', 'test/seed-secrets.test.ts'], {
    cwd: scratch,
    encoding: 'utf8',
  });

  if (result.status === 0) {
    console.error('MUTANT SURVIVED: test/seed-secrets.test.ts passed with rm(...).catch(...) removed from src/install/seed-secrets.ts');
    console.error(result.stdout.split('\n').slice(-10).join('\n'));
    process.exit(1);
  }

  console.log('MUTANT CAUGHT: test/seed-secrets.test.ts failed when rm(...).catch(...) was removed.');
  process.exit(0);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
