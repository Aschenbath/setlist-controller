import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const moduleUrl = new URL(`file://${resolve('src/server/log-stamps.ts')}`).href;

const childCode = `
import { stampOutput } from ${JSON.stringify(moduleUrl)};
stampOutput(() => new Date('2026-12-27T12:00:00.000Z'));
let called = false;
process.stdout.write('hello\\n', 'utf8', () => { called = true; });
setTimeout(() => {
  process.stderr.write('CALLBACK_CALLED=' + called + '\\n');
  process.exit(called ? 0 : 1);
}, 50);
`;

const result = spawnSync(process.execPath, ['--input-type=module', '-e', childCode], { encoding: 'utf8' });
console.log('stdout:', JSON.stringify(result.stdout));
console.log('stderr:', JSON.stringify(result.stderr));
if (result.status !== 0) {
  console.error('FAIL: process.stdout.write(chunk, "utf8", cb) silently dropped cb after stampOutput()');
  process.exit(1);
}
console.log('PASS: callback invoked');
