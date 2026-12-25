import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { openPassStore, takeRuns } from './pass-store.ts';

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

test('takes what a run recorded once, and nothing when it is missing or cut short', () => {
  const runsFolder = path.join(folder, 'runs');
  const runs = [{ test: 'one.test.ts', filesRun: [], filesLoaded: [], setupFiles: [] }];
  const write = (text: string) => {
    mkdirSync(runsFolder);
    writeFileSync(path.join(runsFolder, 'runs.json'), text);
  };
  write(JSON.stringify(runs));
  expect(takeRuns(runsFolder)).toEqual(runs);
  expect(takeRuns(runsFolder)).toEqual([]);
  write('[{');
  expect(takeRuns(runsFolder)).toEqual([]);
});
