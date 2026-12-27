import { ruleSchema, type Account, type Category, type Rule } from '@budget/core';
import { problemsByField } from '#src/lib/problems-by-field.ts';
import { readStatement } from '#src/lib/rule-statements.ts';
import type { RuleFields } from './types.ts';

interface ReadRuleInput {
  name: string;
  statement: string;
  enabled: boolean;
  categories: readonly Category[];
  accounts: readonly Account[];
  was: Partial<Pick<Rule, 'categoryId' | 'transferAccountId'>> | undefined;
}

const NO_RULE = { query: '', categoryId: null, transferAccountId: null, payee: null, memo: null };

export function readRule({ name, statement, enabled, categories, accounts, was }: ReadRuleInput) {
  const read = readStatement({ text: statement, categories, accounts, was });
  const fields: RuleFields = { name, ...(read.ok ? read.rule : NO_RULE), enabled };
  const { name: unnamed, ...others } = problemsByField(ruleSchema.safeParse(fields));
  const statementProblem = read.ok ? Object.values(others).find((problem) => problem !== undefined) : read.message;
  return { fields, problems: { name: unnamed, statement: statementProblem } };
}
