import js from '@eslint/js';
import tanstackQuery from '@tanstack/eslint-plugin-query';
import vitest from '@vitest/eslint-plugin';
import prettier from 'eslint-config-prettier';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import importX from 'eslint-plugin-import-x';
import onlyError from 'eslint-plugin-only-error';
import playwright from 'eslint-plugin-playwright';
import reactHooks from 'eslint-plugin-react-hooks';
import security from 'eslint-plugin-security';
import sonarjs from 'eslint-plugin-sonarjs';
import unicorn from 'eslint-plugin-unicorn';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { COMPONENT_LAYERS, SHARED_PIECES, namesOnlyFor, refusedIn } from './eslint.components.js';
import { RULES_LEFT_TO_OXLINT } from './eslint.native.js';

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

const FUNCTION_VERBS = [
  'accept act add adjust announce answer apply approve arrange ask assign attempt authenticate authorize automate begin',
  'bootstrap break bring build cancel categorise change check choose claim clear close collapse combine commit compare',
  'compile complete compute confirm connect convert count cover create declare decode default delay delete derive describe',
  'digest dismiss drag drop edit encode end ensure enter escape evaluate exchange expect expire explain export fail fetch',
  'fill find finish fit focus fold follow forget format fund generate get give go group handle hash hear hide highlight',
  'hold identify import insert issue join judge keep launch lay leave limit link list load locate log look make map mark',
  'mask match measure merge migrate move mutate name narrow navigate normalise notify open pack pad pair parse pass pause',
  'pay peek pick plan play prefetch prepare press preview propose put quote rank read recategorise reconcile reconnect',
  'record reduce refit refresh refuse register regroup release relink reload remember remove rename render renew reorder',
  'repay replace replan report request require reset resolve restore resume retry return review round run save scale scan',
  'search select send serve set settle share shorten show sign skip snooze sort speak spend split squash start step stop',
  'submit subscribe subtract suggest sum summarise swap switch sync take tick tidy time toggle tokenize track try type',
  'unchange undo unlink unsettle unsnooze unsubscribe unwrap update upload validate wait walk warm watch wear wrap write',
]
  .join(' ')
  .replaceAll(' ', '|');

const QUESTION_WORDS = 'is|are|was|has|have|had|can|could|do|does|did|should';

const NAMES_SET_ELSEWHERE = 'componentDidCatch|key';

const VERB_FIRST = {
  format: null,
  custom: {
    regex: `^(?:[A-Z]|(?:${NAMES_SET_ELSEWHERE})$|(?:${FUNCTION_VERBS}|${QUESTION_WORDS}|use|on|to|with|without)(?![a-z]))`,
    match: true,
  },
};

const VERB_FIRST_FUNCTIONS = [
  'error',
  { selector: ['function', 'classMethod'], ...VERB_FIRST },
  { selector: 'variable', types: ['function'], ...VERB_FIRST },
  { selector: 'variable', types: ['function'], modifiers: ['destructured'], format: null },
];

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
      ...SHARED_PIECES.filter(({ homes }) => !homes.includes(home)).map(({ from = 'antd', names, use }) => ({
        name: from,
        ...(names && { importNames: names }),
        message: `Use ${use}, so that it looks and works the same everywhere.`,
      })),
    ],
  },
];

const HOMES = [...new Set(SHARED_PIECES.flatMap(({ homes }) => homes))];

const HOME_MADE_FORMATS = {
  selector: [
    "NewExpression[callee.object.name='Intl'][callee.property.name=/^(DateTimeFormat|NumberFormat)$/]",
    'CallExpression[callee.property.name=/^(toLocaleString|toLocaleDateString|toLocaleTimeString|toFixed)$/]',
  ].join(', '),
  message: 'Write dates, times and money with the functions in #src/lib/format.ts, and add one there if none fits.',
};

const DOM_TITLE = "JSXAttribute[name.name='title']";
const WITH_A_TITLE = '/^([a-z].*|Button|Tag|Text|Paragraph|Link|PlainButton|SlimPill|.*(Outlined|Filled|TwoTone))$/';

const HOVER_ONLY = {
  selector: `JSXOpeningElement[name.name=${WITH_A_TITLE}] > ${DOM_TITLE}, JSXOpeningElement[name.property.name=${WITH_A_TITLE}] > ${DOM_TITLE}`,
  message:
    'Only a mouse can open a title. Use addTip or nameTip from #src/lib/tip.ts on a control, Explained for words, or CutShort for a name that may not fit.',
};

const NAMELESS_TABLE = {
  selector: "JSXOpeningElement[name.name='table']:not(:has(> JSXAttribute[name.name=/^aria-label(ledby)?$/]))",
  message: 'Say what the table lists with an aria-label.',
};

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
    plugins: { 'import-x': importX },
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
      '@typescript-eslint/member-ordering': 'error',
      'no-restricted-imports': ['error', { patterns: [NO_PARENT_IMPORTS] }],
      'import-x/no-cycle': 'error',
      'unicorn/no-null': 'off',
      'unicorn/consistent-class-member-order': ['error', { order: CLASS_MEMBER_ORDER }],
      'sonarjs/redundant-type-aliases': 'off',
    },
  },
  {
    files: ['packages/web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  ...tanstackQuery.configs['flat/recommended'].map((config) => ({
    ...config,
    files: ['packages/web/src/**/*.{ts,tsx}'],
  })),
  {
    files: [inWeb('**/*.{ts,tsx}')],
    rules: {
      'no-restricted-imports': keepToSharedPieces(''),
      'no-restricted-syntax': ['error', HOME_MADE_FORMATS, HOVER_ONLY, NAMELESS_TABLE],
    },
  },
  ...COMPONENT_LAYERS.map(({ folder }) => ({
    files: [inWeb(`${folder}**/*.{ts,tsx}`)],
    rules: { 'no-restricted-imports': keepToSharedPieces(folder) },
  })),
  ...HOMES.map((home) => ({ files: [inWeb(home)], rules: { 'no-restricted-imports': keepToSharedPieces(home) } })),
  { files: [inWeb('components/core/CutShort.tsx')], rules: { 'no-restricted-syntax': ['error', HOME_MADE_FORMATS] } },
  { files: [inWeb('lib/format.ts')], rules: { 'no-restricted-syntax': 'off' } },
  {
    files: ['packages/*/test/**', 'scripts/**/*.test.ts'],
    ...vitest.configs.recommended,
    settings: { vitest: { vitestImports: ['bun:test'] } },
  },
  {
    files: ['scripts/**', '**/test/**'],
    rules: { 'security/detect-non-literal-fs-filename': 'off' },
  },
  {
    files: ['**/*.{ts,tsx}'],
    ignores: ['**/test/**', '**/*.test.{ts,tsx}', 'e2e/**'],
    rules: { '@typescript-eslint/naming-convention': VERB_FIRST_FUNCTIONS },
  },
  {
    files: ['**/*.{js,mjs}'],
    ...tseslint.configs.disableTypeChecked,
  },
  prettier,
  {
    rules: {
      '@typescript-eslint/no-array-constructor': 'off',
      '@typescript-eslint/no-useless-constructor': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
      'security/detect-object-injection': 'error',
    },
  },
  { rules: Object.fromEntries(RULES_LEFT_TO_OXLINT.map((name) => [name, 'off'])) },
);
