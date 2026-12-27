import { expect, test } from 'vitest';
import { describeRun, keepPassed, type TestSession } from './run-collector.ts';

const GETTER = '() => { try { return Page } catch {} }';

const makeSession = ({ errors = [] }: { errors?: unknown[] } = {}): TestSession => ({
  config: { root: '/repo' },
  projects: [
    {
      name: 'web',
      config: {
        root: '/repo/web',
        setupFiles: ['test/setup.ts'],
        globalSetup: '/repo/web/test/prepare.ts',
      },
      vite: {
        environments: {
          ssr: { moduleGraph: { getModuleById: () => undefined } },
          client: {
            moduleGraph: {
              getModuleById: (id) =>
                id === '/repo/web/page.ts' ? { transformResult: { code: GETTER } } : undefined,
            },
          },
        },
      },
    },
  ],
  state: {
    getFiles: () => [
      { filepath: '/repo/web/good.test.ts', result: { state: 'pass' } },
      { filepath: '/repo/web/bad.test.ts', result: { state: 'fail' } },
      { filepath: '/repo/web/unfinished.test.ts' },
    ],
    getUnhandledErrors: () => errors,
  },
});

const functions = [{ startOffset: 0, endOffset: GETTER.length }];
const coverage = [
  { url: 'file:///repo/web/page.ts', functions },
  { url: 'file:///repo/core/sum.ts', functions },
];

const NOTHING_RUN = { filesRun: [], filesLoaded: [], setupFiles: [] };

test('describes what a test file ran, loaded and was set up with', () => {
  expect(
    describeRun(makeSession(), { testFiles: ['good.test.ts'], projectName: 'web', coverage }),
  ).toEqual([
    {
      test: 'web/good.test.ts',
      filesRun: ['core/sum.ts'],
      filesLoaded: ['web/page.ts', 'core/sum.ts'],
      setupFiles: ['web/test/setup.ts', 'web/test/prepare.ts'],
    },
  ]);
});

test('describes nothing for an unknown project, or when nothing was recorded', () => {
  expect(
    describeRun(makeSession(), { testFiles: ['good.test.ts'], projectName: 'other', coverage }),
  ).toEqual([]);
  expect(describeRun(makeSession(), { testFiles: ['good.test.ts'], projectName: 'web' })).toEqual(
    [],
  );
});

test('keeps only the test files that passed, and none after a stray error', () => {
  const runs = ['good', 'bad', 'unfinished'].map((name) => ({
    ...NOTHING_RUN,
    test: `web/${name}.test.ts`,
  }));
  const sessionWithError = makeSession({ errors: [new Error('stray')] });
  expect(keepPassed(makeSession(), runs)).toEqual([runs[0]]);
  expect(keepPassed(sessionWithError, runs)).toEqual([]);
});
