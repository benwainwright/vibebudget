import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const NO_BREAK_SPACE = '\u{A0}';

const lintFixture = (lines: string[], name = 'fixture.tsx') => {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'lint-test-'));
  try {
    const file = path.join(folder, name);
    writeFileSync(file, lines.join('\n'));
    return spawnSync(path.resolve('node_modules/.bin/oxlint'), ['-c', '.oxlintrc.json', file, '-f', 'unix'], { encoding: 'utf8' });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
};

const rulesOnLine = (output: string, line: number) =>
  output
    .split('\n')
    .filter((report) => /fixture\.\w+:(?<line>\d+):/.exec(report)?.groups?.['line'] === String(line))
    .map((report) => /\/(?<rule>[^/]+)\]$/.exec(report)?.groups?.['rule']);

test('native linting rejects comments and excess parameters without flagging URL strings', () => {
  const result = lintFixture([
    'if (0 < item < 10) run();',
    'if (left < right || left === right) run();',
    'items.forEach(item => print(item));',
    'eval(input);',
    'require(input);',
    'value += value + 2;',
    '// text',
    'if (left == right) run();',
    '/* block */',
    '/** docs */',
    'const url = "https://example.com";',
    'const view = <div>{/* jsx */}</div>;',
    'class Example { constructor(first, second, third) {} }',
    'const example = (first, second, third) => first;',
    '//',
    '/**/',
  ]);
  expect(result.status).toBe(1);
  expect(result.stdout).toContain('oxc(bad-comparison-sequence)');
  expect(result.stdout).toContain('oxc(double-comparisons)');
  expect(result.stdout).toContain('unicorn(no-array-for-each)');
  expect(result.stdout).toContain('eslint(no-eval)');
  expect(result.stdout).toContain('import(no-dynamic-require)');
  expect(result.stdout).toContain('oxc(misrefactored-assign-op)');
  expect(result.stdout.match(/eslint\(no-warning-comments\)/g)).toHaveLength(6);
  expect(result.stdout).toContain('eslint(eqeqeq)');
  expect(result.stdout.match(/eslint\(max-params\)/g)).toHaveLength(2);
});

test('native linting rejects function constructors and early defaults but allows typed undefined', () => {
  const { stdout } = lintFixture([
    'const build = new Function(input);',
    'switch (choice) { default: run(); break; case 1: stop(); }',
    'let value = undefined;',
    'const missing = hasText(undefined);',
    'const nothing = () => undefined;',
  ]);
  expect(rulesOnLine(stdout, 1)).toContain('eslint(no-new-func)');
  expect(rulesOnLine(stdout, 2)).toContain('eslint(default-case-last)');
  expect(rulesOnLine(stdout, 3)).toContain('unicorn(no-useless-undefined)');
  expect(rulesOnLine(stdout, 4)).not.toContain('unicorn(no-useless-undefined)');
  expect(rulesOnLine(stdout, 5)).not.toContain('unicorn(no-useless-undefined)');
});

test('native linting rejects the Sonar and Unicorn mistakes it replaced', () => {
  const { stdout } = lintFixture([
    'if (flag) { var inner = 1; } use(inner);',
    'new Map();',
    'for (var index = 0; index < 3; index++) { use(() => index); }',
    'outer: for (const item of items) { break outer; }',
    'const zero = count * 0;',
    'promise.then(run, fail);',
    "const sorted = ['b', 'a'].sort();",
    `const spaced = 'a${NO_BREAK_SPACE}b';`,
  ]);
  expect(rulesOnLine(stdout, 1)).toContain('eslint(block-scoped-var)');
  expect(rulesOnLine(stdout, 2)).toContain('eslint(no-new)');
  expect(rulesOnLine(stdout, 3)).toContain('eslint(no-loop-func)');
  expect(rulesOnLine(stdout, 4)).toContain('eslint(no-labels)');
  expect(rulesOnLine(stdout, 5)).toContain('oxc(erasing-op)');
  expect(rulesOnLine(stdout, 6)).toContain('promise(prefer-catch)');
  expect(rulesOnLine(stdout, 7)).toContain('typescript(require-array-sort-compare)');
  expect(rulesOnLine(stdout, 8)).toContain('eslint(no-irregular-whitespace)');
});

test('native linting rejects undefined names in JavaScript files', () => {
  const { stdout } = lintFixture(
    ['export const value = undefinedThing;', "export const known = typeof missingGlobal === 'string';"],
    'fixture.mjs',
  );
  expect(rulesOnLine(stdout, 1)).toContain('eslint(no-undef)');
  expect(rulesOnLine(stdout, 2)).not.toContain('eslint(no-undef)');
});
