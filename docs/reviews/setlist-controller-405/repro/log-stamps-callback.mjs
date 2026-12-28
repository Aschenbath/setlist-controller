import { strict as assert } from 'node:assert';
import { stampOutput } from '../../../../src/server/log-stamps.ts';

stampOutput(() => new Date('2026-12-01T09:14:03.512Z'));

let called = false;
process.stdout.write('probe\n', 'utf8', () => {
  called = true;
});

await new Promise((resolve) => setTimeout(resolve, 50));
assert.equal(called, true, 'expected write(chunk, encoding, cb) callback to be invoked');
