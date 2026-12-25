import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const turnOff = (rules) => Object.fromEntries(rules.map((rule) => [rule, 'off']));

export default tseslint.config(
  { ignores: ['**/dist', '**/coverage', '**/.vercel', '**/.data', 'playwright-report', 'test-results', 'api'] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
      'max-lines-per-function': ['error', { max: 30 }],
      'no-magic-numbers': ['error', { ignore: [0, 1, -1], ignoreArrayIndexes: true, enforceConst: true, ignoreEnums: true }],
    },
  },
  {
    files: ['packages/web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // Tests use plain amounts, and a describe block counts as one long function.
    files: ['**/*.test.{ts,tsx}', '**/testing/**', '**/test/**', 'e2e/**'],
    rules: {
      'max-lines-per-function': 'off',
      'no-magic-numbers': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    // Plain scripts and config belong to no TypeScript project, so there are no types to check them with.
    files: ['**/*.{js,mjs}'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    // Not split up to fit AGENTS.md yet. Take a path off this list once it is.
    files: [
      'packages/api/src/data-transfer/data-transfer.ts',
      'packages/api/src/db/client.ts',
      'packages/api/src/monzo/mock-bank.ts',
      'packages/api/src/pot-sync/pot-sync.ts',
      'packages/api/src/warnings/warnings.ts',
      'packages/web/**/*.{js,ts,tsx}',
    ],
    rules: { 'max-lines-per-function': 'off' },
  },
  {
    // Not refactored for the stricter rules yet. Take a path off this list once it is.
    files: ['packages/web/**/*.{ts,tsx}', 'packages/api/src/monzo/mock-bank.ts', 'packages/api/test/**', 'e2e/**', '**/*.config.ts'],
    rules: turnOff([
      '@typescript-eslint/await-thenable',
      '@typescript-eslint/no-base-to-string',
      '@typescript-eslint/no-confusing-void-expression',
      '@typescript-eslint/no-deprecated',
      '@typescript-eslint/no-dynamic-delete',
      '@typescript-eslint/no-extraneous-class',
      '@typescript-eslint/no-floating-promises',
      '@typescript-eslint/no-invalid-void-type',
      '@typescript-eslint/no-misused-promises',
      '@typescript-eslint/no-misused-spread',
      '@typescript-eslint/no-non-null-assertion',
      '@typescript-eslint/no-redundant-type-constituents',
      '@typescript-eslint/no-unnecessary-condition',
      '@typescript-eslint/no-unnecessary-type-assertion',
      '@typescript-eslint/no-unnecessary-type-parameters',
      '@typescript-eslint/no-unsafe-argument',
      '@typescript-eslint/no-unsafe-assignment',
      '@typescript-eslint/no-unsafe-call',
      '@typescript-eslint/no-unsafe-class-instance-assignment',
      '@typescript-eslint/no-unsafe-member-access',
      '@typescript-eslint/no-unsafe-return',
      '@typescript-eslint/no-unused-expressions',
      '@typescript-eslint/no-unused-vars',
      '@typescript-eslint/require-await',
      '@typescript-eslint/restrict-plus-operands',
      '@typescript-eslint/unbound-method',
      '@typescript-eslint/use-unknown-in-catch-callback-variable',
      'no-magic-numbers',
    ]),
  },
  prettier,
);
