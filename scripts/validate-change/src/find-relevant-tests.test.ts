import { expect, test } from 'vitest';
import { findRelevantTests } from './find-relevant-tests.ts';

const WEB_RULES_TEST = 'packages/web/test/RulesPage.test.tsx';
const API_RULES_TEST = 'packages/api/test/automation.test.ts';
const CORE_RULES_TEST = 'packages/core/src/matching.test.ts';
const WEB_APP_TEST = 'packages/web/test/App.test.tsx';
const API_APP_TEST = 'packages/api/test/app.test.ts';
const JOURNEY = 'e2e/journey.spec.ts';
const RULES_SPEC = 'e2e/rules.spec.ts';

const paths = [
  WEB_RULES_TEST,
  API_RULES_TEST,
  CORE_RULES_TEST,
  WEB_APP_TEST,
  API_APP_TEST,
  JOURNEY,
  RULES_SPEC,
  'e2e/scenarios.spec.ts',
  'e2e/users.spec.ts',
  ...['accounts', 'budget', 'cover', 'search', 'statement'].map((name) => `e2e/${name}.spec.ts`),
  'packages/web/src/format.test.ts',
];

const importers = new Map(
  Object.entries({
    'packages/web/src/pages/RulesPage.tsx': ['packages/web/src/App.tsx'],
    'packages/web/src/App.tsx': ['packages/web/test/harness.tsx'],
    'packages/web/test/harness.tsx': [WEB_RULES_TEST, WEB_APP_TEST],
    'packages/web/src/Preview.tsx': ['packages/web/src/pages/RulesPage.tsx', 'packages/web/test/harness.tsx', WEB_APP_TEST],
    'packages/web/src/Everywhere.tsx': ['RulesPage', 'Scenario', 'UsersPage', 'PotPage'].map((name) => `packages/web/src/${name}.tsx`),
    'packages/web/src/Frame.tsx': ['packages/web/src/App.tsx'],
    'packages/core/src/lonely.ts': [CORE_RULES_TEST, WEB_RULES_TEST],
  }).map(([file, from]) => [file, new Set(from)]),
);

const findTests = (...changed: string[]) => findRelevantTests(changed, { paths, importers });

test('a page runs its feature’s tests in its own package, and end to end', () => {
  expect(findTests('packages/web/src/pages/RulesPage.tsx')).toEqual({ unitTests: [WEB_RULES_TEST], specs: [RULES_SPEC], isShared: false });
});

test('something in the core runs its feature’s tests everywhere', () => {
  expect(findTests('packages/core/src/matching.ts').unitTests).toEqual([API_RULES_TEST, CORE_RULES_TEST, WEB_RULES_TEST]);
});

test('a file not named after a feature takes the features of what uses it, and the tests that import it', () => {
  expect(findTests('packages/web/src/Preview.tsx')).toEqual({
    unitTests: [WEB_APP_TEST, WEB_RULES_TEST],
    specs: [RULES_SPEC],
    isShared: false,
  });
});

test.each(['packages/web/src/Everywhere.tsx', 'packages/web/src/Frame.tsx', 'packages/web/src/App.tsx'])(
  '%s, used across the app, runs the main journey',
  (changed) => {
    expect(findTests(changed)).toEqual({ unitTests: [WEB_APP_TEST], specs: [JOURNEY], isShared: true });
  },
);

test('a setting for every package runs the tests of both apps', () => {
  expect(findTests('package.json')).toEqual({ unitTests: [API_APP_TEST, WEB_APP_TEST], specs: [JOURNEY], isShared: true });
});

test('a feature with no tests of its own in the package runs the whole app’s', () => {
  expect(findTests('packages/api/src/people.ts')).toEqual({ unitTests: [API_APP_TEST], specs: ['e2e/users.spec.ts'], isShared: false });
});

test('a file nothing uses when it runs has only the tests that import it', () => {
  expect(findTests('packages/core/src/lonely.ts')).toEqual({ unitTests: [CORE_RULES_TEST], specs: [], isShared: false });
  expect(findTests('packages/core/src/types.ts')).toEqual({ unitTests: [], specs: [], isShared: false });
});

test('a changed test runs itself, unless it was deleted', () => {
  expect(findTests(RULES_SPEC, WEB_RULES_TEST, 'packages/web/test/gone.test.ts')).toEqual({
    unitTests: [WEB_RULES_TEST],
    specs: [RULES_SPEC],
    isShared: false,
  });
});

test('a test helper runs the tests that use it', () => {
  expect(findTests('packages/web/test/harness.tsx')).toEqual({ unitTests: [WEB_APP_TEST, WEB_RULES_TEST], specs: [], isShared: false });
});

test('a test helper nothing uses runs nothing', () => {
  expect(findTests('packages/web/test/unused.ts')).toEqual({ unitTests: [], specs: [], isShared: false });
});

test('an end-to-end helper runs its feature end to end, and no unit tests', () => {
  expect(findTests('e2e/pages/rules.ts')).toEqual({ unitTests: [], specs: [RULES_SPEC], isShared: false });
});

test('a change across many features runs the main journey in place of most of the end-to-end tests', () => {
  const pages = ['Accounts', 'Budget', 'Cover', 'Rules', 'Users', 'Scenarios'].map((name) => `packages/web/src/${name}Page.tsx`);
  expect(findTests(...pages).specs).toHaveLength(6);
  expect(findTests(...pages, 'packages/web/src/StatementForm.tsx')).toMatchObject({ specs: [JOURNEY], isShared: true });
});

test('a document has no tests', () => {
  expect(findTests('README.md')).toEqual({ unitTests: [], specs: [], isShared: false });
});
