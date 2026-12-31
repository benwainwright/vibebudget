import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, expect, test } from 'bun:test';
import { openPassStore, readPasses, takeRuns } from './pass-store.ts';

const folder = mkdtempSync(path.join(tmpdir(), 'passes-'));

afterAll(() => {
  rmSync(folder, { recursive: true });
});

test('keeps the last pass of each test file', () => {
  const store = openPassStore(path.join(folder, 'passes'));
  const pass = { test: 'web/one.test.ts', filesRun: ['web/one.ts'], fingerprint: 'a' };
  expect(store.read(pass.test)).toBeUndefined();
  store.save(pass);
  store.save({ ...pass, fingerprint: 'b' });
  expect(store.read(pass.test)).toEqual({ ...pass, fingerprint: 'b' });
  expect(readdirSync(path.join(folder, 'passes'))).toHaveLength(1);
});

test('keeps what a test printed when it failed, and ignores a failure it cannot read', () => {
  const store = openPassStore(path.join(folder, 'failures'));
  const failed = {
    test: 'web/two.test.ts',
    filesRun: [],
    fingerprint: 'a',
    failure: { output: 'expected 2', savedAt: 5 },
  };
  store.save(failed);
  expect(store.read(failed.test)).toEqual(failed);
  store.save({ ...failed, failure: { output: 'expected 2', savedAt: 'later' } } as never);
  expect(store.read(failed.test)).toBeUndefined();
});

test('reads every result it keeps, skipping what it cannot read', () => {
  const resultsFolder = path.join(folder, 'everything');
  const store = openPassStore(resultsFolder);
  const pass = { test: 'web/one.test.ts', filesRun: [], fingerprint: 'a' };
  expect(readPasses(resultsFolder)).toEqual([]);
  store.save(pass);
  writeFileSync(path.join(resultsFolder, 'broken.json'), '{');
  expect(readPasses(resultsFolder)).toEqual([pass]);
});

test('takes what a run recorded once, and nothing when it is missing or cut short', () => {
  const runsFolder = path.join(folder, 'runs');
  const runs = [
    { test: 'one.test.ts', filesRun: [], filesLoaded: [], setupFiles: [] },
    { test: 'two.test.ts', filesRun: [], filesLoaded: [], setupFiles: [], failure: 'expected 2' },
  ];
  const write = (text: string) => {
    mkdirSync(runsFolder);
    writeFileSync(path.join(runsFolder, 'runs.json'), text);
  };
  write(JSON.stringify(runs));
  expect(takeRuns(runsFolder)).toEqual(runs);
  expect(takeRuns(runsFolder)).toEqual([]);
  write('[{');
  expect(takeRuns(runsFolder)).toEqual([]);
  write(JSON.stringify([{ ...runs[0], failure: 2 }]));
  expect(takeRuns(runsFolder)).toEqual([]);
});
