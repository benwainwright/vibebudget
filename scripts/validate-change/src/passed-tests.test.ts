import { expect, test } from 'bun:test';
import { LIST_ALL_FILES, readCodebase } from './codebase.ts';
import { prepareFingerprints } from './fingerprint.ts';
import { describePasses, splitTests, type Pass } from './passed-tests.ts';

const TEST = 'packages/web/test/RulesPage.test.tsx';
const RULES = 'packages/web/src/RulesPage.tsx';
const POTS = 'packages/web/src/PotsPage.tsx';
const SETUP = 'packages/web/test/setup.ts';
const CORE = 'packages/core/src/index.ts';

const TEST_SOURCE = "import { App } from '../src/App.tsx';\ntest('works', () => App());";
const SETUP_SOURCE = "import './matchers.ts';";
const POTS_SOURCE = "import { LIMIT } from '@budget/core';\nconst most = LIMIT;\nexport const PotsPage = () => most;";
const CORE_SOURCE = "export * from './sum.ts';\nexport * from './limit.ts';\nexport { one as first } from './first.ts';";
const BEFORE = {
  [TEST]: TEST_SOURCE,
  [SETUP]: SETUP_SOURCE,
  'packages/web/test/matchers.ts': 'export const matchers = () => 1;',
  'packages/web/src/App.tsx':
    "import './styles.css';\nimport { RulesPage } from './RulesPage.tsx';\nimport { PotsPage } from './PotsPage.tsx';\nexport const App = () => [RulesPage(), PotsPage];",
  [RULES]: "import { sum } from '@budget/core';\nexport const RulesPage = () => sum(1);",
  [POTS]: POTS_SOURCE,
  [CORE]: CORE_SOURCE,
  'packages/core/src/sum.ts': 'export const sum = (one: number) => one;',
  'packages/core/src/limit.ts': 'export const LIMIT = 5;',
  'packages/core/src/other-sum.ts': 'export const sum = (one: number) => one + 1;',
  'packages/core/src/other-limit.ts': 'export const LIMIT = 5;',
  'packages/core/src/first.ts': 'export const one = 1, two = 2;',
  'packages/web/src/styles.css': 'a {}',
  'packages/api/drizzle/0001.sql': 'select 1',
  'package-lock.json': '{}',
  'README.md': 'Hello',
};

const FILES_RUN = [TEST, 'packages/web/src/App.tsx', RULES, 'packages/core/src/sum.ts'];

type Sources = Record<string, string>;

const readCode = async (sources: Sources, surroundings: string) => {
  const contents = new Map(Object.entries(sources));
  const tools = {
    readGit: () => Promise.resolve(Object.keys(sources).join('\0')),
    readSource: (path: string) => contents.get(path) ?? '',
    isThere: () => true,
  };
  const codebase = await readCodebase(tools, LIST_ALL_FILES);
  return { codebase, takeFingerprint: prepareFingerprints(codebase, surroundings) };
};

const SAVED_AT = 1_000_000;
const MINUTE = 60_000;

const pass = async (filesLoaded: string[] = [], failure?: string): Promise<Pass[]> => {
  const code = await readCode(BEFORE, 'today');
  const run = { test: TEST, filesRun: FILES_RUN, filesLoaded, setupFiles: [SETUP] };
  const runs = [failure === undefined ? run : { ...run, failure }];
  return describePasses({ ...code, runs, savedAt: SAVED_AT });
};

const isSkippedAfter = async (changes: Sources, { surroundings = 'today', loaded = [] as string[] } = {}) => {
  const [passed] = await pass(loaded);
  const { takeFingerprint } = await readCode({ ...BEFORE, ...changes }, surroundings);
  return splitTests([TEST], { readPass: () => passed, takeFingerprint, now: SAVED_AT }).alreadyPassed.length === 1;
};

test.each<[string, Sources]>([
  ['nothing', {}],
  ['what a page it never opened does', { [POTS]: POTS_SOURCE.replace('=> most', '=> most + 1') }],
  [
    'the parts such a page is made of',
    {
      [POTS]: `import { Row } from './Row.tsx';\n${POTS_SOURCE}`,
      'packages/web/src/Row.tsx': 'export const Row = () => 1;',
    },
  ],
  ['a file it never loads', { 'packages/core/src/first.ts': 'export const one = 1, two = 3;' }],
  [
    'what else the core offers',
    {
      [CORE]: `${CORE_SOURCE}\nexport * from './more.ts';`,
      'packages/core/src/more.ts': 'export const more = 1;',
    },
  ],
  ['a document or a style', { 'README.md': 'Bye', 'packages/web/src/styles.css': 'b {}' }],
])('skips a test that passed after a change to %s', async (_change, changes) => {
  await expect(isSkippedAfter(changes)).resolves.toBe(true);
});

test.each<[string, Sources]>([
  ['the test', { [TEST]: `${TEST_SOURCE}\ntest('more', () => {});` }],
  ['code it runs', { 'packages/core/src/sum.ts': 'export const sum = (one: number) => one + 2;' }],
  ['a value in a file it only loads', { 'packages/core/src/limit.ts': 'export const LIMIT = 6;' }],
  ['a page it never opened, which now does something as it loads', { [POTS]: `${POTS_SOURCE}\nstart();` }],
  ['where a function it runs comes from', { [CORE]: CORE_SOURCE.replace('./sum.ts', './other-sum.ts') }],
  ['where a value it loads comes from', { [CORE]: CORE_SOURCE.replace('./limit.ts', './other-limit.ts') }],
  ['what a name stands for', { [CORE]: CORE_SOURCE.replace('one as', 'two as') }],
  ['its setup', { [SETUP]: `${SETUP_SOURCE}\nstart();` }],
  ['what its setup uses', { 'packages/web/test/matchers.ts': 'export const matchers = () => 2;' }],
  ['a migration', { 'packages/api/drizzle/0001.sql': 'select 2' }],
  ['a new migration', { 'packages/api/drizzle/0002.sql': 'select 2' }],
  ['the locked packages', { 'package-lock.json': '{ }' }],
  ['how tests are chosen', { 'scripts/validate-change/src/fingerprint.ts': '' }],
])('runs a test again after a change to %s', async (_change, changes) => {
  await expect(isSkippedAfter(changes)).resolves.toBe(false);
});

test('runs a test again after a file it loaded unexpectedly changes, or in other surroundings', async () => {
  const FIRST = 'packages/core/src/first.ts';
  const changes = { [FIRST]: 'export const one = 1, two = 3;' };
  await expect(isSkippedAfter({}, { loaded: [FIRST] })).resolves.toBe(true);
  await expect(isSkippedAfter(changes, { loaded: [FIRST] })).resolves.toBe(false);
  await expect(isSkippedAfter({}, { surroundings: 'tomorrow' })).resolves.toBe(false);
});

test('runs a test again when a file it ran has gone, or when it never passed', async () => {
  const [passed] = await pass();
  const remaining = Object.fromEntries(Object.entries(BEFORE).filter(([file]) => file !== RULES));
  const { takeFingerprint } = await readCode(remaining, 'today');
  expect(splitTests([TEST], { readPass: () => passed, takeFingerprint, now: SAVED_AT })).toEqual({
    toRun: [TEST],
    alreadyPassed: [],
    alreadyFailed: [],
  });
  const memory = { readPass: () => undefined, takeFingerprint, now: SAVED_AT };
  expect(splitTests([TEST], memory).toRun).toEqual([TEST]);
});

test('remembers nothing about a test that loaded a file it cannot watch', async () => {
  await expect(pass(['../elsewhere.ts'])).resolves.toEqual([]);
});

test('remembers nothing about the tests of scripts, which look around the repository', async () => {
  const run = { test: 'scripts/check.test.ts', filesRun: [], filesLoaded: [], setupFiles: [] };
  const code = await readCode(BEFORE, 'today');
  expect(describePasses({ ...code, runs: [run], savedAt: SAVED_AT })).toEqual([]);
});

const splitAfterFailing = async (changes: Sources, minutesLater = 0) => {
  const [failed] = await pass([], 'expected 2');
  const { takeFingerprint } = await readCode({ ...BEFORE, ...changes }, 'today');
  const now = SAVED_AT + minutesLater * MINUTE;
  return splitTests([TEST], { readPass: () => failed, takeFingerprint, now });
};

test('reuses a recent failure, with what the test printed, while nothing it can reach changes', async () => {
  await expect(splitAfterFailing({}, 14)).resolves.toEqual({
    toRun: [],
    alreadyPassed: [],
    alreadyFailed: [{ test: TEST, output: 'expected 2', savedAt: SAVED_AT }],
  });
});

test('runs a failed test again once the failure is 15 minutes old', async () => {
  await expect(splitAfterFailing({}, 15)).resolves.toMatchObject({ toRun: [TEST] });
});

test('runs a failed test again after a change to anything it can reach, even unrun code', async () => {
  const changes = { [POTS]: POTS_SOURCE.replace('=> most', '=> most + 1') };
  await expect(splitAfterFailing(changes)).resolves.toMatchObject({ toRun: [TEST] });
});
