import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { planShards } from '../../../../test/shard-plan.ts';

const timings = JSON.parse(readFileSync('test/shard-timings.json', 'utf8'));
const excluded = /^test\/(contract-|build-set-skill|eos-recording-scripts\.test\.ts|install-launcher-scripts\.test\.ts)/;
const activeHead = readdirSync('test')
  .filter((name) => name.endsWith('.test.ts'))
  .map((name) => `test/${name}`)
  .filter((file) => !excluded.test(file))
  .sort();

const checkSpread = (label, files) => {
  const shards = planShards(files, timings, 6);
  const summaries = shards.map((shard, index) => ({
    shard: index + 1,
    files: shard.length,
    zeros: shard.filter((file) => timings[file] === 0).length,
    exactTenths: shard.reduce((sum, file) => sum + Math.round((timings[file] ?? 0) * 10), 0),
  }));
  const minTenths = Math.min(...summaries.map((entry) => entry.exactTenths));
  const tiedAtMin = summaries.filter((entry) => entry.exactTenths === minTenths);
  const counts = tiedAtMin.map((entry) => entry.files);
  const spread = Math.max(...counts) - Math.min(...counts);
  console.log(label, summaries.map((entry) => `S${entry.shard}:${entry.files}f(${entry.zeros}z,${entry.exactTenths / 10}s)`).join(' '));
  return { label, spread, tiedAtMin };
};

const headResult = checkSpread('HEAD (146 files):', activeHead);
const splitResult = checkSpread('All timings keys (156 files, with #397):', Object.keys(timings));

assert.ok(
  headResult.spread <= 1,
  `Expected shards tied at the minimum recorded seconds on HEAD to differ by at most 1 file, got spread=${headResult.spread}: ${JSON.stringify(headResult.tiedAtMin)}`,
);
assert.ok(
  splitResult.spread <= 1,
  `Expected shards tied at the minimum recorded seconds across all 156 files to differ by at most 1 file, got spread=${splitResult.spread}: ${JSON.stringify(splitResult.tiedAtMin)}`,
);
