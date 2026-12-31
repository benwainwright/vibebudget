import { hasText, SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID, type RuleStatement, type Transaction } from '@budget/core';
import { formatCount } from '#src/lib/counted.ts';
import { isClearingCategory, type WantedChanges } from './read-changes.ts';

export interface Proposal extends WantedChanges {
  readonly matches: readonly Transaction[];
  readonly account: string | undefined;
  readonly shownOnly: string | undefined;
}

type Assigned = RuleStatement['set'];

const setTo = (what: string, value: string) => `set the ${what} to “${value.trim()}”`;

const getCategoryChange = (set: Assigned, category: string) =>
  isClearingCategory(set) ? 'take off the category' : setTo('category', category);

const getMemoChange = (memo: string) => (hasText(memo.trim()) ? setTo('memo', memo) : 'clear the memo');

const listChangesIn = (set: Assigned) =>
  [
    set.category !== undefined && getCategoryChange(set, set.category),
    set.transfer !== undefined && `record a transfer to or from “${set.transfer.trim()}”`,
    set.payee !== undefined && setTo('payee', set.payee),
    set.memo !== undefined && getMemoChange(set.memo),
  ].filter((change) => change !== false);

const countIn = (matches: readonly Transaction[], categoryId: string) =>
  matches.filter((transaction) => transaction.categoryId === categoryId).length;

function listLossesIn({ changes, matches }: Proposal): string[] {
  if (changes.categoryId === undefined) {
    return [];
  }
  const splits = countIn(matches, SPLIT_CATEGORY_ID);
  const transfers = changes.categoryId === TRANSFER_CATEGORY_ID ? 0 : countIn(matches, TRANSFER_CATEGORY_ID);
  return [
    splits > 0 && `${formatCount(splits, 'split transaction')} will lose the split.`,
    transfers > 0 && `${formatCount(transfers, 'transfer')} will become ordinary spending or income.`,
  ].filter((loss) => loss !== false);
}

export function describeChanges(proposal: Proposal): string {
  const { set, where, account } = proposal;
  const place = account === undefined ? '' : ` in ${account}`;
  const changes = new Intl.ListFormat('en-GB').format(listChangesIn(set));
  return [`This will ${changes} for everything${place} that matches ${where}.`, ...listLossesIn(proposal), 'This can’t be undone.'].join(
    ' ',
  );
}
