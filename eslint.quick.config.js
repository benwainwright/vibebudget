import tseslint from 'typescript-eslint';
import everyRule from './eslint.config.js';

const plugins = Object.assign({}, ...everyRule.map((config) => config.plugins ?? {}));

const isNeedingTypes = ({ meta }) => meta?.docs?.requiresTypeChecking === true;

const rulesNeedingTypes = Object.entries(plugins).flatMap(([plugin, { rules = {} }]) =>
  Object.entries(rules)
    .filter(([, rule]) => isNeedingTypes(rule))
    .map(([name]) => `${plugin}/${name}`),
);

const rulesWrongWithoutTypes = [
  'unicorn/no-array-fill-with-reference-type',
  'unicorn/no-unsafe-string-replacement',
  'unicorn/prefer-default-parameters',
  'unicorn/prefer-dom-node-text-content',
  'unicorn/prefer-includes-over-repeated-comparisons',
  'unicorn/prefer-minimal-ternary',
  'unicorn/prefer-string-raw',
];

export default [
  ...everyRule,
  tseslint.configs.disableTypeChecked,
  { rules: Object.fromEntries([...rulesNeedingTypes, ...rulesWrongWithoutTypes].map((rule) => [rule, 'off'])) },
];
