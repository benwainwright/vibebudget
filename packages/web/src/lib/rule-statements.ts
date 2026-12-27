import {
  type Rule,
  type Category,
  type Account,
  type RuleStatement,
  TRANSFER_CATEGORY_ID,
  INCOME_CATEGORY_ID,
  formatRuleStatement,
  parseRuleStatement,
  hasText,
} from '@budget/core';

type RuleAction = Pick<Rule, 'query' | 'categoryId' | 'transferAccountId' | 'payee' | 'memo'>;

const INCOME_NAME = 'Ready to Assign';

const isSame = (first: string, second: string) =>
  first.trim().toLowerCase() === second.trim().toLowerCase();

const ownFirst = <T extends { id: string }>(list: readonly T[], own: string | null | undefined) =>
  list.toSorted((first, second) => Number(second.id === own) - Number(first.id === own));

interface StatementOfInput {
  rule: RuleAction;
  categories: readonly Category[];
  accounts: readonly Account[];
}

function targetOf({ rule, categories, accounts }: StatementOfInput): RuleStatement['set'] {
  const { categoryId, transferAccountId } = rule;
  if (categoryId === TRANSFER_CATEGORY_ID && hasText(transferAccountId)) {
    return {
      transfer:
        accounts.find((account) => account.id === transferAccountId)?.name ?? transferAccountId,
    };
  }
  if (categoryId === null) {
    return {};
  }
  if (categoryId === INCOME_CATEGORY_ID) {
    return { category: INCOME_NAME };
  }
  return {
    category: categories.find((category) => category.id === categoryId)?.name ?? categoryId,
  };
}

export function statementOf(input: StatementOfInput): string {
  const { payee, memo, query } = input.rule;
  return formatRuleStatement({
    set: { ...targetOf(input), ...(payee !== null && { payee }), ...(memo !== null && { memo }) },
    where: query,
  });
}

interface ReadStatementInput {
  text: string;
  categories: readonly Category[];
  accounts: readonly Account[];
  was?: Partial<Pick<RuleAction, 'categoryId' | 'transferAccountId'>> | undefined;
}

type Target = Pick<RuleAction, 'categoryId' | 'transferAccountId'>;
type Found = { ok: true; target: Target } | { ok: false; message: string };

function findCategory(name: string, { categories, was = {} }: ReadStatementInput): Found {
  if (isSame(name, INCOME_NAME)) {
    return { ok: true, target: { categoryId: INCOME_CATEGORY_ID, transferAccountId: null } };
  }
  const found = ownFirst(categories, was.categoryId).find((category) =>
    isSame(category.name, name),
  );
  return found
    ? { ok: true, target: { categoryId: found.id, transferAccountId: null } }
    : { ok: false, message: `There’s no category called ${name}` };
}

function findAccount(name: string, { accounts, was = {} }: ReadStatementInput): Found {
  const found = ownFirst(accounts, was.transferAccountId).find(
    (account) => !account.closed && isSame(account.name, name),
  );
  return found
    ? { ok: true, target: { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: found.id } }
    : { ok: false, message: `There’s no open account called ${name}` };
}

function findTarget(
  { category, transfer }: RuleStatement['set'],
  input: ReadStatementInput,
): Found {
  const inCategory: Found =
    category === undefined
      ? { ok: true, target: { categoryId: null, transferAccountId: null } }
      : findCategory(category, input);
  return transfer === undefined || !inCategory.ok ? inCategory : findAccount(transfer, input);
}

export function readStatement(
  input: ReadStatementInput,
): { ok: true; rule: RuleAction } | { ok: false; message: string } {
  const parsed = parseRuleStatement(input.text);
  if (!parsed.ok) {
    return { ok: false, message: parsed.error.message };
  }
  const { set, where } = parsed.statement;
  const found = findTarget(set, input);
  const payee = set.payee?.trim();
  const rest = { payee: hasText(payee) ? payee : null, memo: set.memo?.trim() ?? null };
  return found.ok ? { ok: true, rule: { query: where, ...found.target, ...rest } } : found;
}
