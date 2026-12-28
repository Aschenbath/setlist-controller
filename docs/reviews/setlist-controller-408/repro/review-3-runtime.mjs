import { execFileSync } from 'node:child_process';
import { relative } from 'node:path';

const changes = {
  disk: ['src/server/atem.ts', 'const time = workingTimeLeft(recording);\n  const shownTime', 'const time = recording.disks.find((disk) => disk.working)?.timeLeft ?? null;\n  const shownTime'],
  timeout: ['test/harness.ts', 'if (open.length > 0) throw new Error', 'if (open.length > 1) throw new Error'],
};
const [target, before, after] = changes[process.env.PROBE];
export default {
  test: { include: ['test/**/*.test.ts'], globalSetup: [], fsModuleCache: false, maxWorkers: 2 },
  plugins: [{
    name: 'review-408',
    enforce: 'pre',
    transform(code, id) {
      const file = relative(process.cwd(), id);
      if (process.env.OLD && file.endsWith('.test.ts')) {
        console.log('Base test: ' + file);
        return execFileSync('git', ['show', process.env.OLD + ':' + file], { encoding: 'utf8' });
      }
      if (file !== target) return;
      if (code.split(before).length !== 2 || before === after) throw new Error('Unexpected source in ' + file);
      console.log('Changed ' + file + ' for ' + process.env.PROBE);
      return code.replace(before, after);
    },
  }],
};
