import {
  formatRuleStatement,
  INCOME_CATEGORY_ID,
  parseRuleStatement,
  TRANSFER_CATEGORY_ID,
  type Account,
  type Category,
  type Rule,
  type RuleStatement,
} from '@budget/core';

type RuleAction = Pick<Rule, 'query' | 'categoryId' | 'transferAccountId' | 'payee' | 'memo'>;

const INCOME_NAME = 'Ready to Assign';
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const ownFirst = <T extends { id: string }>(list: readonly T[], own: string | null | undefined) =>
  [...list].sort((a, b) => Number(b.id === own) - Number(a.id === own));

/**
 * A rule written as `set … where …`, naming its category and accounts as
 * they're called now; one that's gone keeps its id.
 */
export function statementOf(rule: RuleAction, categories: readonly Category[], accounts: readonly Account[]): string {
  const set: RuleStatement['set'] = {};
  if (rule.categoryId === TRANSFER_CATEGORY_ID && rule.transferAccountId) {
    set.transfer = accounts.find((account) => account.id === rule.transferAccountId)?.name ?? rule.transferAccountId;
  } else if (rule.categoryId === INCOME_CATEGORY_ID) set.category = INCOME_NAME;
  else if (rule.categoryId !== null) set.category = categories.find((category) => category.id === rule.categoryId)?.name ?? rule.categoryId;
  if (rule.payee !== null) set.payee = rule.payee;
  if (rule.memo !== null) set.memo = rule.memo;
  return formatRuleStatement({ set, where: rule.query });
}

/**
 * What a rule written as `set … where …` does, with its category and account found by name, or what's wrong with it.
 * Several can share a name, so one that still has the name of the rule's own, `was`, stays that one.
 */
export function readStatement(
  text: string,
  categories: readonly Category[],
  accounts: readonly Account[],
  was: Partial<Pick<RuleAction, 'categoryId' | 'transferAccountId'>> = {},
): { ok: true; rule: RuleAction } | { ok: false; message: string } {
  const parsed = parseRuleStatement(text);
  if (!parsed.ok) return { ok: false, message: parsed.error.message };
  const { set, where } = parsed.statement;
  let categoryId: string | null = null;
  let transferAccountId: string | null = null;
  if (set.category !== undefined) {
    const found = same(set.category, INCOME_NAME)
      ? INCOME_CATEGORY_ID
      : ownFirst(categories, was.categoryId).find((category) => same(category.name, set.category as string))?.id;
    if (found === undefined) return { ok: false, message: `There’s no category called ${set.category}` };
    categoryId = found;
  }
  if (set.transfer !== undefined) {
    const found = ownFirst(accounts, was.transferAccountId).find(
      (account) => !account.closed && same(account.name, set.transfer as string),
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
