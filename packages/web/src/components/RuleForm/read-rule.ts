import { ruleSchema, type Account, type Category, type Rule } from '@budget/core';
import { firstProblem } from '../../lib/first-problem.ts';
import { readStatement } from '../../lib/rule-statements.ts';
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
  const problem = read.ok || name.trim() === '' ? firstProblem(ruleSchema.safeParse(fields)) : read.message;
  return { fields, problem };
}
