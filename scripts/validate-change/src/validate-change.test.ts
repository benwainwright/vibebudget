import { hasText } from '@budget/core';
import { expect, test } from 'vitest';
import type { Pass } from './passed-tests.ts';
import type { Command } from './run-command.ts';
import { isStagedChangeValid } from './validate-change.ts';

const SOURCES = new Map(
  Object.entries({
    'packages/web/src/RulesPage.tsx': 'export const RulesPage = () => null;',
    'packages/web/src/RulesPage.test.tsx': "import { RulesPage } from './RulesPage.tsx';",
    'packages/web/src/App.tsx': "import { RulesPage } from './RulesPage.tsx';",
  }),
);

const RULES_TEST = 'packages/web/src/RulesPage.test.tsx';

interface Setup {
  staged: string;
  unstaged?: string;
  failing?: string[];
  passes?: Map<string, Pass>;
  sources?: Map<string, string>;
  editDuringTests?: string;
  approvedConfig?: string;
  branch?: string;
}

const validate = async ({
  staged,
  unstaged = '',
  failing = [],
  passes = new Map(),
  sources = new Map(SOURCES),
  editDuringTests,
  approvedConfig = '',
  branch = 'main',
}: Setup) => {
  const ran: string[] = [];
  const lines: string[] = [];
  const run = ({ name, command, options }: Command) => {
    ran.push([command, ...options.filter((option) => !option.startsWith('--coverage'))].join(' '));
    if (command === 'vitest' && hasText(editDuringTests)) {
      sources.set('packages/web/src/RulesPage.tsx', editDuringTests);
    }
    return Promise.resolve({
      name,
      isPassed: !failing.includes(command),
      output: failing.includes(command) ? `${command} is unhappy` : '',
    });
  };
  const isValid = await isStagedChangeValid({
    approvedConfig,
    readGit: (options) => {
      if (options[0] === 'branch') {
        return Promise.resolve(`${branch}\n`);
      }
      if (options[0] === 'ls-files') {
        return Promise.resolve([...sources.keys(), 'gone.ts', ''].join('\0'));
      }
      return Promise.resolve(options.includes('--cached') ? staged : unstaged);
    },
    readSource: (path) => sources.get(path) ?? '',
    isThere: (path) => sources.has(path),
    runQuietly: run,
    print: (line) => {
      lines.push(line);
    },
    describeSurroundings: () => 'today',
    passes: {
      read: (path) => passes.get(path),
      save: (pass) => {
        passes.set(pass.test, pass);
      },
    },
    folderForRuns: 'runs',
    takeRuns: () =>
      ran.some((command) => command.startsWith('vitest'))
        ? [
            {
              test: RULES_TEST,
              filesRun: ['packages/web/src/RulesPage.tsx'],
              filesLoaded: [],
              setupFiles: [],
            },
          ]
        : [],
  });
  return { isValid, ran, printed: lines.join('\n') };
};

const STAGED_PAGE = 'M\0packages/web/src/RulesPage.tsx\0';
const TYPECHECK = 'tsc --pretty -p packages/web/tsconfig.json';
const LINT = 'scripts/lint-edit.sh packages/web/src/RulesPage.tsx';
const FORMATTING = 'prettier --check --ignore-unknown packages/web/src/RulesPage.tsx';
const UNIT_TESTS = 'vitest run packages/web/src/RulesPage.test.tsx';

test('runs only what the staged files affect', async () => {
  const { isValid, ran, printed } = await validate({ staged: STAGED_PAGE });
  expect(isValid).toBe(true);
  expect(ran).toEqual([TYPECHECK, LINT, FORMATTING, UNIT_TESTS]);
  expect(printed).toContain('Staged files\n  packages/web/src/RulesPage.tsx');
  expect(printed).toContain('✓ The staged change passes');
  expect(printed).not.toContain('Edited again');
});

test.each(['tsc', 'scripts/lint-edit.sh', 'prettier', 'vitest'])(
  'shows what’s wrong when %s fails',
  async (command) => {
    const { isValid, ran, printed } = await validate({ staged: STAGED_PAGE, failing: [command] });
    expect(isValid).toBe(false);
    expect(ran).toEqual([TYPECHECK, LINT, FORMATTING, UNIT_TESTS]);
    expect(printed).toContain(`${command} is unhappy`);
    expect(printed).toContain('✗ The staged change has problems');
  },
);

test('says when only the closest tests run, and when files changed after staging', async () => {
  const { printed } = await validate({
    staged: 'M\0packages/web/src/App.tsx\0',
    unstaged: 'packages/web/src/App.tsx\0',
  });
  expect(printed).toContain('The pipeline runs the rest');
  expect(printed).toContain(
    'Edited again since staging, so checked as they are on disk\n  packages/web/src/App.tsx',
  );
});

test('runs nothing for a deleted document, or for a file with no tests that fails to lint', async () => {
  await expect(validate({ staged: 'D\0README.md\0' })).resolves.toMatchObject({
    isValid: true,
    ran: [],
  });
  const { isValid, printed } = await validate({
    staged: 'M\0eslint.config.js\0',
    approvedConfig: 'eslint.config.js',
    failing: ['scripts/lint-edit.sh'],
  });
  expect(isValid).toBe(false);
  expect(printed).toContain('scripts/lint-edit.sh is unhappy');
});

test('stops before any check when the lint rules change without approval', async () => {
  const { isValid, ran, printed } = await validate({ staged: 'M\0eslint.config.js\0' });
  expect(isValid).toBe(false);
  expect(ran).toEqual([]);
  expect(printed).toContain('unless the user has approved the change');
});

test('stops before any check when the commit is on a branch', async () => {
  const { isValid, ran, printed } = await validate({ staged: STAGED_PAGE, branch: 'new-idea' });
  expect(isValid).toBe(false);
  expect(ran).toEqual([]);
  expect(printed).toContain('git switch main');
});

test('has nothing to do when nothing is staged', async () => {
  const { isValid, ran, printed } = await validate({ staged: '' });
  expect(isValid).toBe(true);
  expect(ran).toEqual([]);
  expect(printed).toBe('Nothing is staged, so there is nothing to check');
});

test('skips tests that passed earlier until something they run changes', async () => {
  const passes = new Map<string, Pass>();
  await validate({ staged: STAGED_PAGE, passes });

  const again = await validate({ staged: STAGED_PAGE, passes });
  expect(again.isValid).toBe(true);
  expect(again.ran).toEqual([TYPECHECK, LINT, FORMATTING]);
  expect(again.printed).toContain('Unit tests to run: none');
  expect(again.printed).toContain(
    `Unit tests that passed earlier, with nothing they run changed since\n  ${RULES_TEST}`,
  );

  const sources = new Map([
    ...SOURCES,
    ['packages/web/src/RulesPage.tsx', 'export const RulesPage = () => 1;'],
  ]);
  const edited = await validate({ staged: STAGED_PAGE, passes, sources });
  expect(edited.ran).toContain(UNIT_TESTS);
});

test('forgets a pass when something it ran was edited meanwhile', async () => {
  const passes = new Map<string, Pass>();
  await validate({
    staged: STAGED_PAGE,
    passes,
    editDuringTests: 'export const RulesPage = () => 2;',
  });
  expect(passes.size).toBe(0);
});
