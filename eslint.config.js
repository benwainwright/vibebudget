import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import betterMaxParams from 'eslint-plugin-better-max-params';
import noComments from 'eslint-plugin-no-comments';
import playwright from 'eslint-plugin-playwright';
import reactHooks from 'eslint-plugin-react-hooks';
import security from 'eslint-plugin-security';
import sonarjs from 'eslint-plugin-sonarjs';
import unicorn from 'eslint-plugin-unicorn';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import unfinished from './eslint.unfinished.json' with { type: 'json' };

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

export default tseslint.config(
  { ignores: ['**/dist', '**/coverage', '**/.vercel', '**/.data', 'playwright-report', 'test-results', '.worktrees', 'api'] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  sonarjs.configs.recommended,
  unicorn.configs.recommended,
  security.configs.recommended,
  { files: ['e2e/**'], ...playwright.configs['flat/recommended'] },
  {
    plugins: { 'no-comments': noComments, 'better-max-params': betterMaxParams },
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
  {
    files: ['**/*.test.{ts,tsx}', '**/test/**', 'e2e/**'],
    rules: {
      'max-lines': 'off',
      'max-lines-per-function': 'off',
      'no-magic-numbers': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    files: ['**/*.{js,mjs}'],
    ...tseslint.configs.disableTypeChecked,
  },
  ...Object.entries(unfinished).map(([file, rules]) => ({
    files: [file],
    rules: Object.fromEntries(rules.map((rule) => [rule, 'off'])),
  })),
  prettier,
);
