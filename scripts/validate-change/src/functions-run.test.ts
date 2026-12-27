import { expect, test } from 'vitest';
import { hasRunOwnFunction, readFilesRun, startRecording } from './functions-run.ts';

const CODE =
  'exportName("Page", () => { try { return Page } catch {} });\nfunction Page() { return 1; }';
const GETTER = { startOffset: CODE.indexOf('() =>'), endOffset: CODE.indexOf(');') };
const PAGE = { startOffset: CODE.indexOf('function'), endOffset: CODE.length };

const makeFunction = ({ startOffset, endOffset }: typeof PAGE, count: number) => ({
  ranges: [{ startOffset: startOffset + 10, endOffset: endOffset + 10, count }],
});

const WHOLE_FILE = makeFunction({ startOffset: 0, endOffset: CODE.length }, 1);

test('asks for the cheapest record of which functions run', async () => {
  const asked: unknown[] = [];
  await startRecording({
    post: (...request) => {
      asked.push(request);
      return Promise.resolve();
    },
  });
  expect(asked).toEqual([
    ['Profiler.enable'],
    ['Profiler.startPreciseCoverage', { callCount: false, detailed: false }],
  ]);
});

test('reads the functions run in each project file, placed from where its code starts', async () => {
  const functions = [
    WHOLE_FILE,
    WHOLE_FILE,
    makeFunction(GETTER, 0),
    makeFunction(PAGE, 1),
    { ranges: [] },
  ];
  const result = [
    { url: 'file:///repo/page.ts', functions },
    { url: 'file:///repo/node_modules/react/index.js', functions },
    { url: 'node:fs', functions },
  ];
  await expect(
    readFilesRun({ post: () => Promise.resolve({ result }) }, () => 10),
  ).resolves.toEqual([{ url: 'file:///repo/page.ts', functions: [PAGE] }]);
});

test('does not count another file reading an export as running it, unless the code is unknown', () => {
  const run = (...functions: (typeof PAGE)[]) => ({ url: 'file:///repo/page.ts', functions });
  expect(hasRunOwnFunction(run(GETTER), CODE)).toBe(false);
  expect(hasRunOwnFunction(run(GETTER, PAGE), CODE)).toBe(true);
  expect(hasRunOwnFunction(run(GETTER), undefined)).toBe(true);
  expect(hasRunOwnFunction(run(), undefined)).toBe(false);
});
