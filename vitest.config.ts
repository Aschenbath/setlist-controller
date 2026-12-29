import { defineConfig } from 'vitest/config';
import { ShardSequencer } from './test/shard-sequencer.ts';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: ['./test/global-setup.ts'],
    maxWorkers: 4,
    // Longer than the harness waits for a snapshot (WAIT_TIMEOUT_MS in test/harness.ts), so a wait that fails says what it
    // waited for.
    testTimeout: 10_000,
    // CI runs the suite in shards (.github/workflows/ci.yml), split by each file's recorded seconds.
    sequence: { sequencer: ShardSequencer },
  },
});
