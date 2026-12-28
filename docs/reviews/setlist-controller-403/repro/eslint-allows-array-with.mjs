import assert from 'node:assert/strict';
import { ESLint } from 'eslint';
import ts from 'typescript';

// 1. Confirm TypeScript's repo config (lib: ES2024) allows Array.prototype.with in web/ code.
const configPath = ts.findConfigFile('.', ts.sys.fileExists, 'tsconfig.json');
assert.ok(configPath, 'tsconfig.json must exist');
const parsed = ts.parseJsonConfigFileContent(ts.readConfigFile(configPath, ts.sys.readFile).config, ts.sys, '.');
const probeCode = 'const a: number[] = [1, 2]; export const x = a.with(0, 9);\n';
const host = ts.createCompilerHost(parsed.options);
const origGetSourceFile = host.getSourceFile.bind(host);
host.getSourceFile = (name, lang) => (name.endsWith('_probe_with.ts') ? ts.createSourceFile(name, probeCode, lang) : origGetSourceFile(name, lang));
host.fileExists = (name) => name.endsWith('_probe_with.ts') || ts.sys.fileExists(name);
const program = ts.createProgram(['web/src/_probe_with.ts'], parsed.options, host);
const tsErrors = ts.getPreEmitDiagnostics(program, program.getSourceFile('web/src/_probe_with.ts'));
assert.equal(tsErrors.length, 0, 'tsconfig.json (ES2024) permits Array.prototype.with');

// 2. Confirm runtime fails when Array.prototype.with is absent (Safari before iPadOS 16).
const ownWith = Object.getOwnPropertyDescriptor(Array.prototype, 'with');
Reflect.deleteProperty(Array.prototype, 'with');
try {
  assert.throws(() => [1, 2].with(0, 9), TypeError);
} finally {
  if (ownWith) Object.defineProperty(Array.prototype, 'with', ownWith);
}

// 3. Assert ESLint's browser guard rejects Array.prototype.with in both web/ and src/shared/.
const eslint = new ESLint();
for (const filePath of ['web/src/_probe_with.ts', 'src/shared/_probe_with.ts']) {
  const [result] = await eslint.lintText(probeCode, { filePath });
  const restricted = (result?.messages ?? []).filter((m) => m.ruleId === 'no-restricted-properties');
  assert.ok(
    restricted.length > 0,
    `Expected eslint.config.js to reject Array.prototype.with in ${filePath}, got ${restricted.length} errors`,
  );
}
console.log('PASS: eslint.config.js rejects Array.prototype.with in web/ and src/shared/.');
