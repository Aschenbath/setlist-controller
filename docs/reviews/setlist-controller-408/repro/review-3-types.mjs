import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const ts = createRequire(resolve('package.json'))('typescript');
const config = ts.readConfigFile('tsconfig.json', ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, process.cwd());
const host = ts.createCompilerHost(parsed.options);
const read = host.readFile.bind(host);
let changed = false;
host.readFile = (path) => {
  if (process.env.OLD && path.endsWith('/test/atem-switcher.test.ts')) {
    return execFileSync('git', ['show', process.env.OLD + ':test/atem-switcher.test.ts'], { encoding: 'utf8' });
  }
  const source = read(path);
  if (!path.endsWith('/atem-connection/dist/atem.d.ts')) return source;
  const result = source.replace('error: [string];', 'error: [string, context?: string];');
  changed = result !== source;
  return result;
};
const program = ts.createProgram(parsed.fileNames, parsed.options, host);
const errors = ts.getPreEmitDiagnostics(program);
if (!changed) throw new Error('No change applied');
console.log('ATEM error with optional context, diagnostics:', errors.length);
console.log(ts.formatDiagnostics(errors, host));
process.exitCode = errors.length ? 1 : 0;
