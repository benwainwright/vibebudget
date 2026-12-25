import { expect, test } from 'vitest';
import type { Command } from './run-command.ts';
import { isStagedChangeValid } from './validate-change.ts';

const SOURCES = new Map(
  Object.entries({
    'packages/web/src/RulesPage.tsx': 'export const RulesPage = () => null;',
    'packages/web/src/RulesPage.test.tsx': "import { RulesPage } from './RulesPage.tsx';",
    'packages/web/src/App.tsx': "import { RulesPage } from './RulesPage.tsx';",
    'e2e/rules.spec.ts': '',
    'e2e/journey.spec.ts': '',
  }),
);

interface Setup {
  staged: string;
  unstaged?: string;
  failing?: string[];
}

const validate = async ({ staged, unstaged = '', failing = [] }: Setup) => {
  const ran: string[] = [];
  const lines: string[] = [];
  const run = ({ name, command, options }: Command) => {
    ran.push([command, ...options].join(' '));
    return Promise.resolve({
      name,
      isPassed: !failing.includes(command),
      output: failing.includes(command) ? `${command} is unhappy` : '',
    });
  };
  const isValid = await isStagedChangeValid({
    readGit: (options) => {
      if (options[0] === 'ls-files') return Promise.resolve([...SOURCES.keys(), 'gone.ts', ''].join('\0'));
      return Promise.resolve(options.includes('--cached') ? staged : unstaged);
    },
    readSource: (path) => SOURCES.get(path) ?? '',
    isThere: (path) => SOURCES.has(path),
    runQuietly: run,
    runLive: run,
    print: (line) => {
      lines.push(line);
    },
  });
  return { isValid, ran, printed: lines.join('\n') };
};

const STAGED_PAGE = 'M\0packages/web/src/RulesPage.tsx\0';
const TYPECHECK = 'tsc --pretty -p packages/web/tsconfig.json';
const LINT = 'eslint --color --no-warn-ignored packages/web/src/RulesPage.tsx';
const UNIT_TESTS = 'vitest run packages/web/src/RulesPage.test.tsx';

test('runs only what the staged files affect', async () => {
  const { isValid, ran, printed } = await validate({ staged: STAGED_PAGE });
  expect(isValid).toBe(true);
  expect(ran).toEqual([TYPECHECK, LINT, UNIT_TESTS, 'playwright test e2e/rules.spec.ts']);
  expect(printed).toContain('Staged files\n  packages/web/src/RulesPage.tsx');
  expect(printed).toContain('✓ The staged change passes');
  expect(printed).not.toContain('Edited again');
});

test.each(['tsc', 'eslint', 'vitest'])('shows what’s wrong when %s fails, leaving out the slow tests', async (command) => {
  const { isValid, ran, printed } = await validate({ staged: STAGED_PAGE, failing: [command] });
  expect(isValid).toBe(false);
  expect(ran).toEqual([TYPECHECK, LINT, UNIT_TESTS]);
  expect(printed).toContain(`${command} is unhappy`);
  expect(printed).toContain('End-to-end tests skipped');
});

test('fails when the end-to-end tests do', async () => {
  const { isValid, printed } = await validate({ staged: STAGED_PAGE, failing: ['playwright'] });
  expect(isValid).toBe(false);
  expect(printed).toContain('✗ The staged change has problems');
});

test('says when only the main journey stands in for the rest, and when files changed after staging', async () => {
  const { ran, printed } = await validate({ staged: 'M\0packages/web/src/App.tsx\0', unstaged: 'packages/web/src/App.tsx\0' });
  expect(ran).toContain('playwright test e2e/journey.spec.ts');
  expect(printed).toContain('The pipeline runs the rest');
  expect(printed).toContain('Edited again since staging, so checked as they are on disk\n  packages/web/src/App.tsx');
});

test('runs nothing for a document, or for a file with no tests that fails to lint', async () => {
  await expect(validate({ staged: 'D\0README.md\0' })).resolves.toMatchObject({ isValid: true, ran: [] });
  const { isValid, printed } = await validate({ staged: 'M\0eslint.config.js\0', failing: ['eslint'] });
  expect(isValid).toBe(false);
  expect(printed).not.toContain('skipped');
});

test('has nothing to do when nothing is staged', async () => {
  const { isValid, ran, printed } = await validate({ staged: '' });
  expect(isValid).toBe(true);
  expect(ran).toEqual([]);
  expect(printed).toBe('Nothing is staged, so there is nothing to check');
});
