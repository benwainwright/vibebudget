import {
  type Rule,
  type Category,
  type Account,
  type RuleStatement,
  TRANSFER_CATEGORY_ID,
  INCOME_CATEGORY_ID,
  formatRuleStatement,
  parseRuleStatement,
} from '@budget/core';

type RuleAction = Pick<Rule, 'query' | 'categoryId' | 'transferAccountId' | 'payee' | 'memo'>;

const INCOME_NAME = 'Ready to Assign';

const isSame = (first: string, second: string) => first.trim().toLowerCase() === second.trim().toLowerCase();

const ownFirst = <T extends { id: string }>(list: readonly T[], own: string | null | undefined) =>
  list.toSorted((first, second) => Number(second.id === own) - Number(first.id === own));

interface StatementOfInput {
  rule: RuleAction;
  categories: readonly Category[];
  accounts: readonly Account[];
}

export function statementOf({ rule, categories, accounts }: StatementOfInput): string {
  const set: RuleStatement['set'] = {};
  if (rule.categoryId === TRANSFER_CATEGORY_ID && rule.transferAccountId) {
    set.transfer = accounts.find((account) => account.id === rule.transferAccountId)?.name ?? rule.transferAccountId;
  } else if (rule.categoryId === INCOME_CATEGORY_ID) set.category = INCOME_NAME;
  else if (rule.categoryId !== null) set.category = categories.find((category) => category.id === rule.categoryId)?.name ?? rule.categoryId;
  if (rule.payee !== null) set.payee = rule.payee;
  if (rule.memo !== null) set.memo = rule.memo;
  return formatRuleStatement({ set, where: rule.query });
}

interface ReadStatementInput {
  text: string;
  categories: readonly Category[];
  accounts: readonly Account[];
  was?: Partial<Pick<RuleAction, 'categoryId' | 'transferAccountId'>> | undefined;
}

export function readStatement({
  text,
  categories,
  accounts,
  was = {},
}: ReadStatementInput): { ok: true; rule: RuleAction } | { ok: false; message: string } {
  const parsed = parseRuleStatement(text);
  if (!parsed.ok) return { ok: false, message: parsed.error.message };
  const { set, where } = parsed.statement;
  let categoryId: string | null = null;
  let transferAccountId: string | null = null;
  if (set.category !== undefined) {
    const found = isSame(set.category, INCOME_NAME)
      ? INCOME_CATEGORY_ID
      : ownFirst(categories, was.categoryId).find((category) => isSame(category.name, set.category as string))?.id;
    if (found === undefined) return { ok: false, message: `There’s no category called ${set.category}` };
    categoryId = found;
  }
  if (set.transfer !== undefined) {
    const found = ownFirst(accounts, was.transferAccountId).find(
      (account) => !account.closed && isSame(account.name, set.transfer as string),
    );
    if (found === undefined) return { ok: false, message: `There’s no open account called ${set.transfer}` };
    categoryId = TRANSFER_CATEGORY_ID;
    transferAccountId = found.id;
  }
  return {
    ok: true,
    rule: { query: where, categoryId, transferAccountId, payee: set.payee?.trim() || null, memo: set.memo?.trim() ?? null },
  };
}
