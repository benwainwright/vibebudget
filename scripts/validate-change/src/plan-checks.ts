import { findPackage, isLintable } from './file-kinds.ts';
import { findRelevantTests, type TestableCode } from './find-relevant-tests.ts';
import type { Command } from './run-command.ts';
import type { StagedFile } from './staged-files.ts';

export interface Plan {
  quickChecks: Command[];
  unitTests: string[];
  isShared: boolean;
}

const ROOT_PROJECT = 'tsconfig.json';
const CORE_PROJECT = 'packages/core/tsconfig.json';
const API_PROJECT = 'packages/api/tsconfig.json';
const WEB_PROJECT = 'packages/web/tsconfig.json';
const ALL_PROJECTS = [ROOT_PROJECT, CORE_PROJECT, API_PROJECT, WEB_PROJECT];

const PROJECTS_BY_FOLDER = new Map([
  ['packages/core', ALL_PROJECTS],
  ['packages/api', [API_PROJECT, WEB_PROJECT, ROOT_PROJECT]],
  ['packages/web', [WEB_PROJECT]],
  ['e2e', [ROOT_PROJECT]],
  ['scripts', [ROOT_PROJECT]],
  ['playwright.config.ts', [ROOT_PROJECT]],
  ['scripts/share-tests/src/cli/unit-runner.ts', [ROOT_PROJECT]],
  ['tsconfig.json', [ROOT_PROJECT]],
  ['tsconfig.base.json', ALL_PROJECTS],
  ['package.json', ALL_PROJECTS],
  ['package-lock.json', ALL_PROJECTS],
]);

const canAffectTypes = (file: string) => /\.(?:tsx?|json)$/.test(file);

export const planTypechecks = (paths: string[]): Command[] => {
  const projects = new Set(paths.filter((file) => canAffectTypes(file)).flatMap((file) => PROJECTS_BY_FOLDER.get(findPackage(file)) ?? []));
  return ALL_PROJECTS.filter((project) => projects.has(project)).map((project) => ({
    name: `Typecheck ${project}`,
    command: 'tsc',
    options: ['--pretty', '-p', project],
  }));
};

export const planLint = (files: string[]): Command[] => {
  const lintable = files.filter((file) => isLintable(file));
  return lintable.length === 0 ? [] : [{ name: 'Oxlint', command: 'oxlint', options: lintable }];
};

const planFormatting = (files: string[]): Command[] =>
  files.length === 0
    ? []
    : [
        {
          name: 'Oxfmt',
          command: 'oxfmt',
          options: ['--check', '--no-error-on-unmatched-pattern', ...files],
        },
      ];

export const planChecks = (staged: StagedFile[], codebase: TestableCode): Plan => {
  const paths = staged.map(({ path }) => path);
  const files = staged.filter(({ isDeleted }) => !isDeleted).map(({ path }) => path);
  return {
    quickChecks: [...planTypechecks(paths), ...planLint(files), ...planFormatting(files)],
    ...findRelevantTests(paths, codebase),
  };
};
