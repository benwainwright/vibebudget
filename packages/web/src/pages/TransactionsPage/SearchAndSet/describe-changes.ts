import { hasText, SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID, type RuleStatement, type Transaction } from '@budget/core';
import { counted } from '#src/lib/counted.ts';
import { isClearingCategory, type WantedChanges } from './read-changes.ts';

export interface Proposal extends WantedChanges {
  readonly matches: readonly Transaction[];
  readonly account: string | undefined;
  readonly shownOnly: string | undefined;
}

type Assigned = RuleStatement['set'];

const setTo = (what: string, value: string) => `set the ${what} to “${value.trim()}”`;

const categoryChange = (set: Assigned, category: string) =>
  isClearingCategory(set) ? 'take off the category' : setTo('category', category);

const memoChange = (memo: string) => (hasText(memo.trim()) ? setTo('memo', memo) : 'clear the memo');

const changesIn = (set: Assigned) =>
  [
    set.category !== undefined && categoryChange(set, set.category),
    set.transfer !== undefined && `record a transfer to or from “${set.transfer.trim()}”`,
    set.payee !== undefined && setTo('payee', set.payee),
    set.memo !== undefined && memoChange(set.memo),
  ].filter((change) => change !== false);

const countIn = (matches: readonly Transaction[], categoryId: string) =>
  matches.filter((transaction) => transaction.categoryId === categoryId).length;

function lossesIn({ changes, matches }: Proposal): string[] {
  if (changes.categoryId === undefined) {
    return [];
  }
  const splits = countIn(matches, SPLIT_CATEGORY_ID);
  const transfers = changes.categoryId === TRANSFER_CATEGORY_ID ? 0 : countIn(matches, TRANSFER_CATEGORY_ID);
  return [
    splits > 0 && `${counted(splits, 'split transaction')} will lose the split.`,
    transfers > 0 && `${counted(transfers, 'transfer')} will become ordinary spending or income.`,
  ].filter((loss) => loss !== false);
}

export function describeChanges(proposal: Proposal): string {
  const { set, where, account } = proposal;
  const place = account === undefined ? '' : ` in ${account}`;
  const changes = new Intl.ListFormat('en-GB').format(changesIn(set));
  return [`This will ${changes} for everything${place} that matches ${where}.`, ...lossesIn(proposal), 'This can’t be undone.'].join(' ');
}
