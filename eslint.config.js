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
import { COMPONENT_LAYERS, SHARED_PIECES, namesOnlyFor, refusedIn } from './eslint.components.js';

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

const FOCUS_ON_OPENING = {
  rules: { 'jsx-a11y-x/no-autofocus': ['error', { ignoreNonDOM: true }] },
};

const NO_PARENT_IMPORTS = {
  regex: String.raw`^\.\./`,
  message: "Import from the package's root instead, such as '#src/lib/format.ts'.",
};

const inWeb = (path) => `packages/web/src/${path}`;

const keepToSharedPieces = (home) => [
  'error',
  {
    patterns: [NO_PARENT_IMPORTS, ...refusedIn(home)],
    paths: [
      ...namesOnlyFor(home),
      ...SHARED_PIECES.filter(({ homes }) => !homes.includes(home)).map(
        ({ from = 'antd', names, use }) => ({
          name: from,
          ...(names && { importNames: names }),
          message: `Use ${use}, so that it looks and works the same everywhere.`,
        }),
      ),
    ],
  },
];

const HOMES = [...new Set(SHARED_PIECES.flatMap(({ homes }) => homes))];

const HOME_MADE_FORMATS = {
  selector: [
    "NewExpression[callee.object.name='Intl'][callee.property.name=/^(DateTimeFormat|NumberFormat)$/]",
    'CallExpression[callee.property.name=/^(toLocaleString|toLocaleDateString|toLocaleTimeString|toFixed)$/]',
  ].join(', '),
  message:
    'Write dates, times and money with the functions in #src/lib/format.ts, and add one there if none fits.',
};

const DOM_TITLE = "JSXAttribute[name.name='title']";
const WITH_A_TITLE =
  '/^([a-z].*|Button|Tag|Text|Paragraph|Link|PlainButton|SlimPill|.*(Outlined|Filled|TwoTone))$/';

const HOVER_ONLY = {
  selector: `JSXOpeningElement[name.name=${WITH_A_TITLE}] > ${DOM_TITLE}, JSXOpeningElement[name.property.name=${WITH_A_TITLE}] > ${DOM_TITLE}`,
  message:
    'Only a mouse can open a title. Use tip or nameTip from #src/lib/tip.ts on a control, Explained for words, or CutShort for a name that may not fit.',
};

const NAMELESS_TABLE = {
  selector:
    "JSXOpeningElement[name.name='table']:not(:has(> JSXAttribute[name.name=/^aria-label(ledby)?$/]))",
  message: 'Say what the table lists with an aria-label.',
};

export default tseslint.config(
  {
    ignores: [
      '**/dist',
      '**/coverage',
      '**/.vercel',
      '**/.data',
      'playwright-report',
      'test-results',
      '.worktrees',
      'api',
    ],
  },
  { plugins: { 'only-error': onlyError } },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  sonarjs.configs.recommended,
  unicorn.configs.recommended,
  security.configs.recommended,
  { files: ['e2e/**'], ...playwright.configs['flat/recommended'] },
  {
    plugins: {
      'no-comments': noComments,
      'better-max-params': betterMaxParams,
      'import-x': importX,
    },
    settings: {
      'import-x/resolver-next': [
        createTypeScriptImportResolver({
          project: ['tsconfig.json', 'packages/*/tsconfig.json'],
          noWarnOnMultipleProjects: true,
        }),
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
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
      '@typescript-eslint/explicit-member-accessibility': 'error',
      '@typescript-eslint/member-ordering': 'error',
      'max-lines-per-function': ['error', { max: MOST_LINES_IN_A_FUNCTION, skipBlankLines: true }],
      'no-magic-numbers': [
        'error',
        {
          ignore: [0, 1, -1, 2],
          ignoreArrayIndexes: true,
          enforceConst: true,
          ignoreEnums: true,
          detectObjects: false,
        },
      ],
      complexity: ['error', MOST_BRANCHES_IN_A_FUNCTION],
      'max-depth': ['error', DEEPEST_NESTING],
      'max-statements': ['error', MOST_STATEMENTS_IN_A_FUNCTION],
      'max-classes-per-file': ['error', 1],
      'no-console': 'error',
      'id-length': ['error', { min: 2 }],
      'no-restricted-imports': ['error', { patterns: [NO_PARENT_IMPORTS] }],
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
      'unicorn/filename-case': [
        'error',
        { cases: { kebabCase: true, pascalCase: true, camelCase: true } },
      ],
    },
  },
  {
    files: ['packages/web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  ...[
    jsxA11y.configs.recommended,
    FOCUS_ON_OPENING,
    ...tanstackQuery.configs['flat/recommended'],
  ].map((config) => ({
    ...config,
    files: ['packages/web/src/**/*.{ts,tsx}'],
  })),
  {
    files: [inWeb('**/*.{ts,tsx}')],
    rules: {
      'no-alert': 'error',
      'no-restricted-imports': keepToSharedPieces(''),
      'no-restricted-syntax': ['error', HOME_MADE_FORMATS, HOVER_ONLY, NAMELESS_TABLE],
    },
  },
  ...COMPONENT_LAYERS.map(({ folder }) => ({
    files: [inWeb(`${folder}**/*.{ts,tsx}`)],
    rules: { 'no-restricted-imports': keepToSharedPieces(folder) },
  })),
  ...HOMES.map((home) => ({
    files: [inWeb(home)],
    rules: { 'no-restricted-imports': keepToSharedPieces(home) },
  })),
  {
    files: [inWeb('components/core/CutShort.tsx')],
    rules: { 'no-restricted-syntax': ['error', HOME_MADE_FORMATS] },
  },
  { files: [inWeb('lib/format.ts')], rules: { 'no-restricted-syntax': 'off' } },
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
