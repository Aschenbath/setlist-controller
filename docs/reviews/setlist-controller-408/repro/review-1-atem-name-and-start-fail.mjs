import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Mutation proof for setlist-controller#408 pre-PR review 1, Finding 2:
// Swallows `switcher.startRecording()` rejections in the fallback branch when
// `switcher.nameRecording(...)` also fails in `src/server/atem.ts`, then runs `test/atem.test.ts`.
// Exits 1 while no test in `test/atem.test.ts` catches the silent failure (red);
// exits 0 once a restored test fails against the mutated fallback (green).

const REPO_ROOT = resolve(import.meta.dirname, '../../../..');
const scratch = mkdtempSync(join(tmpdir(), 'repro-408-atem-fallback-'));

try {
  for (const entry of ['package.json', 'tsconfig.json', 'vitest.config.ts', 'src', 'test']) {
    cpSync(join(REPO_ROOT, entry), join(scratch, entry), { recursive: true });
  }
  symlinkSync(join(REPO_ROOT, 'node_modules'), join(scratch, 'node_modules'));

  const atemFile = join(scratch, 'src/server/atem.ts');
  const source = readFileSync(atemFile, 'utf8');
  const target = `      const asked =
        command === 'start'
          ? switcher
              .nameRecording(recordingName(new Date()))
              .catch(failed('name the recording'))
              .then(() => (current() && switcher.recording()?.state !== 'recording' ? switcher.startRecording() : undefined))
          : switcher.stopRecording();`;
  const mutant = `      const asked =
        command === 'start'
          ? switcher
              .nameRecording(recordingName(new Date()))
              .then(
                () => (current() && switcher.recording()?.state !== 'recording' ? switcher.startRecording() : undefined),
                (error: unknown) => {
                  failed('name the recording')(error);
                  if (current() && switcher.recording()?.state !== 'recording') void switcher.startRecording().catch(() => {});
                },
              )
          : switcher.stopRecording();`;
  if (!source.includes(target)) {
    console.error('Could not locate nameRecording/startRecording chain in src/server/atem.ts');
    process.exit(2);
  }
  writeFileSync(atemFile, source.replace(target, mutant));

  const result = spawnSync(join(scratch, 'node_modules/.bin/vitest'), ['run', 'test/atem.test.ts'], {
    cwd: scratch,
    encoding: 'utf8',
  });

  if (result.status === 0) {
    console.error('MUTANT SURVIVED: test/atem.test.ts passed even though startRecording() failure is swallowed after nameRecording() fails');
    console.error(result.stdout.split('\n').slice(-10).join('\n'));
    process.exit(1);
  }

  console.log('MUTANT CAUGHT: test/atem.test.ts failed when startRecording() failure after nameRecording() failure was swallowed.');
  process.exit(0);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
