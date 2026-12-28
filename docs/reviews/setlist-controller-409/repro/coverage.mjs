import { execFileSync } from 'node:child_process';
import { relative } from 'node:path';

const probes = {
  chartKey: [
    ['src/shared/chart.ts', 'move(keys.chartKey, keys.stemsKey)', "move(keys.chartKey ?? 'C', keys.stemsKey)"],
  ],
  spacing: [
    ['src/shared/chart.ts', 'text: line.slice(0, first)', "text: line.slice(0, first).replace(/ +/g, ' ')"],
  ],
  ticks: [
    ['web/src/timeline-model.ts', '(lines?.beats ?? [section.time]).map', 'Array.from({ length: bars }, (_, i) => section.time + i * bpb).map'],
  ],
  hold: [
    ['web/src/hold.ts', 'STOP_HOLD_MS = 1000', 'STOP_HOLD_MS = 800'],
    ['test/css.ts', "parse(readFileSync(path, 'utf8'))", "parse(readFileSync(path, 'utf8').replace('transform 1000ms linear', 'transform 800ms linear'))"],
  ],
};

const changes = probes[process.env.PROBE];
if (!changes) throw new Error('Choose PROBE=chartKey, spacing, ticks or hold');

export default {
  test: { include: ['test/**/*.test.ts'], globalSetup: ['./test/global-setup.ts'], fsModuleCache: false, maxWorkers: 2 },
  plugins: [{
    name: 'review-409',
    enforce: 'pre',
    transform(code, id) {
      const file = relative(process.cwd(), id);
      if (process.env.OLD && file.endsWith('.test.ts')) {
        return execFileSync('git', ['show', process.env.OLD + ':' + file], { encoding: 'utf8' });
      }
      const change = changes.find(([target]) => target === file);
      if (!change) return;
      const [, before, after] = change;
      if (code.split(before).length !== 2) throw new Error('Unexpected source in ' + file);
      console.log('Changed ' + file + ' for ' + process.env.PROBE);
      return code.replace(before, after);
    },
  }],
};
