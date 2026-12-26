import js from '@eslint/js';
import tanstackQuery from '@tanstack/eslint-plugin-query';
import vitest from '@vitest/eslint-plugin';
import prettier from 'eslint-config-prettier';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import betterMaxParams from 'eslint-plugin-better-max-params';
import importX from 'eslint-plugin-import-x';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';
import noComments from 'eslint-plugin-no-comments';
import onlyError from 'eslint-plugin-only-error';
import playwright from 'eslint-plugin-playwright';
import reactHooks from 'eslint-plugin-react-hooks';
import security from 'eslint-plugin-security';
import sonarjs from 'eslint-plugin-sonarjs';
import unicorn from 'eslint-plugin-unicorn';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const MOST_BRANCHES_IN_A_FUNCTION = 10;
const DEEPEST_NESTING = 4;
const MOST_STATEMENTS_IN_A_FUNCTION = 20;
const MOST_LINES_IN_A_FILE = 250;
const MOST_LINES_IN_A_FUNCTION = 30;

const CLASS_MEMBER_ORDER = [
  'static-field',
  'public-field',
  'private-field',
  'static-block',
  'constructor',
  'static-method',
  'public-method',
  'private-method',
];

const FOCUS_ON_OPENING = { rules: { 'jsx-a11y-x/no-autofocus': ['error', { ignoreNonDOM: true }] } };

export default tseslint.config(
  { ignores: ['**/dist', '**/coverage', '**/.vercel', '**/.data', 'playwright-report', 'test-results', '.worktrees', 'api'] },
  { plugins: { 'only-error': onlyError } },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  sonarjs.configs.recommended,
  unicorn.configs.recommended,
  security.configs.recommended,
  { files: ['e2e/**'], ...playwright.configs['flat/recommended'] },
  {
    plugins: { 'no-comments': noComments, 'better-max-params': betterMaxParams, 'import-x': importX },
    settings: {
      'import-x/resolver-next': [
        createTypeScriptImportResolver({ project: ['tsconfig.json', 'packages/*/tsconfig.json'], noWarnOnMultipleProjects: true }),
      ],
      'import-x/parsers': { '@typescript-eslint/parser': ['.ts', '.tsx'] },
    },
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      'no-comments/disallowComments': 'error',
      'better-max-params/better-max-params': ['error', { func: 2, constructor: 2 }],
      'max-lines': ['error', { max: MOST_LINES_IN_A_FILE, skipBlankLines: true }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
      '@typescript-eslint/explicit-member-accessibility': 'error',
      '@typescript-eslint/member-ordering': 'error',
      'max-lines-per-function': ['error', { max: MOST_LINES_IN_A_FUNCTION, skipBlankLines: true }],
      'no-magic-numbers': [
        'error',
        { ignore: [0, 1, -1, 2], ignoreArrayIndexes: true, enforceConst: true, ignoreEnums: true, detectObjects: false },
      ],
      complexity: ['error', MOST_BRANCHES_IN_A_FUNCTION],
      'max-depth': ['error', DEEPEST_NESTING],
      'max-statements': ['error', MOST_STATEMENTS_IN_A_FUNCTION],
      'max-classes-per-file': ['error', 1],
      'no-console': 'error',
      'id-length': ['error', { min: 2 }],
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: String.raw`^\.\./`, message: "Import from the package's root instead, such as '#src/lib/format.ts'." }] },
      ],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/strict-boolean-expressions': ['error', { allowNumber: false }],
      'no-param-reassign': ['error', { props: true }],
      'import-x/no-cycle': 'error',
      eqeqeq: ['error', 'always'],
      'unicorn/no-null': 'off',
      'unicorn/consistent-class-member-order': ['error', { order: CLASS_MEMBER_ORDER }],
      'sonarjs/redundant-type-aliases': 'off',
      'unicorn/filename-case': ['error', { cases: { kebabCase: true, pascalCase: true, camelCase: true } }],
    },
  },
  {
    files: ['packages/web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  ...[jsxA11y.configs.recommended, FOCUS_ON_OPENING, ...tanstackQuery.configs['flat/recommended']].map((config) => ({
    ...config,
    files: ['packages/web/src/**/*.{ts,tsx}'],
  })),
  { files: ['packages/*/test/**', 'scripts/**/*.test.ts'], ...vitest.configs.recommended },
  {
    files: ['**/*.test.{ts,tsx}', '**/test/**', 'e2e/**'],
    rules: {
      'max-lines': 'off',
      'max-lines-per-function': 'off',
      'max-statements': 'off',
      'no-magic-numbers': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/consistent-type-assertions': 'off',
    },
  },
  {
    files: ['scripts/**', '**/test/**'],
    rules: { 'security/detect-non-literal-fs-filename': 'off' },
  },
  {
    files: ['**/*.{js,mjs}'],
    ...tseslint.configs.disableTypeChecked,
  },
  prettier,
  { rules: { curly: ['error', 'all'] } },
);
