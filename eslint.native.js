import reactHooks from 'eslint-plugin-react-hooks';
import unicorn from 'eslint-plugin-unicorn';
import tseslint from 'typescript-eslint';

import native from './.oxlintrc.json' with { type: 'json' };

const RENAMED_NAMESPACES = new Map([
  ['typescript', '@typescript-eslint'],
  ['react', 'react-hooks'],
]);

const PLUGINS_SHARED_WITH_NATIVE = new Map([
  ['@typescript-eslint', tseslint.plugin],
  ['unicorn', unicorn],
  ['react-hooks', reactHooks],
]);

const NATIVE_RULES_STILL_CHECKED_BY_ESLINT = new Set(['react/preserve-manual-memoization']);

const toEslintName = (name) => {
  const [namespace, rule] = name.split('/', 2);
  return rule === undefined ? name : `${RENAMED_NAMESPACES.get(namespace) ?? namespace}/${rule}`;
};

const isDefinedInEslint = (name) => {
  const [namespace, rule] = name.split('/', 2);
  if (rule === undefined) {
    return true;
  }
  const plugin = PLUGINS_SHARED_WITH_NATIVE.get(namespace);
  return plugin !== undefined && Object.hasOwn(plugin.rules, rule);
};

const nativeRules = [native.rules, ...native.overrides.map(({ rules }) => rules)]
  .flatMap((rules) => Object.entries(rules))
  .filter(([, level]) => level !== 'off')
  .map(([name]) => name)
  .filter((name) => !NATIVE_RULES_STILL_CHECKED_BY_ESLINT.has(name))
  .map((name) => toEslintName(name))
  .filter((name) => isDefinedInEslint(name));

const COVERED_BY_DIFFERENTLY_NAMED_NATIVE_RULES = [
  '@typescript-eslint/no-unused-vars',
  'unicorn/no-for-each',
  'unicorn/no-misrefactored-assignment',
  'unicorn/prefer-hoisting-branch-code',
  'unicorn/no-unnecessary-nested-ternary',
  'security/detect-eval-with-expression',
  'security/detect-non-literal-require',
  'sonarjs/array-callback-without-return',
  'sonarjs/bitwise-operators',
  'sonarjs/no-nested-conditional',
  'sonarjs/code-eval',
  'sonarjs/no-primitive-wrappers',
  'sonarjs/prefer-default-last',
  'security/detect-new-buffer',
  'sonarjs/deprecation',
  'sonarjs/different-types-comparison',
  'sonarjs/for-loop-increment-sign',
  'sonarjs/generator-without-yield',
  'sonarjs/no-array-delete',
  'sonarjs/no-control-regex',
  'sonarjs/no-dead-store',
  'sonarjs/no-empty-character-class',
  'sonarjs/no-fallthrough',
  'sonarjs/no-identical-conditions',
  'sonarjs/no-invalid-regexp',
  'sonarjs/no-misleading-array-reverse',
  'sonarjs/no-misleading-character-class',
  'sonarjs/no-redundant-assignments',
  'sonarjs/no-regex-spaces',
  'sonarjs/no-unenclosed-multiline-block',
  'sonarjs/no-unused-vars',
  'sonarjs/unused-import',
  'sonarjs/no-use-of-empty-return-value',
  'sonarjs/no-useless-catch',
  'sonarjs/prefer-regexp-exec',
  'sonarjs/no-duplicate-in-composite',
  'sonarjs/no-hook-setter-in-body',
  'sonarjs/updated-const-var',
  'sonarjs/no-delete-var',
  'sonarjs/no-alphabetical-sort',
  'sonarjs/block-scoped-var',
  'sonarjs/constructor-for-side-effects',
  'sonarjs/function-inside-loop',
  'sonarjs/no-labels',
  'sonarjs/no-implicit-global',
  'sonarjs/fixme-tag',
  'sonarjs/todo-tag',
  'unicorn/logical-assignment-operators',
  'unicorn/no-named-default',
  'unicorn/no-unnecessary-boolean-comparison',
  'unicorn/no-useless-coercion',
  'unicorn/no-useless-concat',
  'unicorn/operator-assignment',
  'unicorn/prefer-regexp-exec',
  'unicorn/no-accidental-bitwise-operator',
  'unicorn/prefer-escaped-irregular-whitespace',
  'unicorn/require-array-sort-compare',
  'unicorn/no-constant-zero-expression',
  'unicorn/prefer-then-catch',
  'unicorn/expiring-todo-comments',
  'unicorn/no-adjacent-block-comments',
  'unicorn/no-asterisk-prefix-in-documentation-comments',
  'unicorn/single-line-block-comment-style',
  'no-dupe-args',
  'no-octal',
];

export const RULES_LEFT_TO_OXLINT = [...nativeRules, ...COVERED_BY_DIFFERENTLY_NAMED_NATIVE_RULES];
