import type { Rule } from '@budget/core';

export const ruleWarning = ({ name }: Rule) =>
  `Delete the rule ${name}? Transactions it already categorised keep their category.`;
