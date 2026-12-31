import {
  hasText,
  getOriginalPayee,
  requirePresent,
  getValue,
  type Account,
  type CategoryExplanation,
  type Transaction,
} from '@budget/core';
import type { NameCategory } from './steps.ts';

interface ReasonInput {
  why: CategoryExplanation;
  transaction: Transaction;
  name: NameCategory;
  accounts: Account[] | undefined;
}

type Facts = Omit<ReasonInput, 'accounts'>;

const selectUncategorised = ({ why, name }: Facts) =>
  hasText(why.automaticCategoryId)
    ? `Your scheduled payments and rules would now give it ${name(why.automaticCategoryId)}. Apply rules on the Rules page fills it in.`
    : 'No scheduled payment or rule matches, and its payee had no category when it came in.';

const describeUnexplained = ({ why, name }: Facts) =>
  hasText(why.automaticCategoryId)
    ? `Your scheduled payments and rules have changed since, and would now give it ${name(why.automaticCategoryId)}. Apply rules on the Rules page changes it.`
    : 'No scheduled payment or rule gives it this now. It came from one that has since changed or from a pot move, or you chose it before the app kept track.';

const REASONS: Record<CategoryExplanation['source'], (facts: Facts) => string> = {
  schedule: ({ why }) => `From the scheduled payment “${requirePresent(why.schedules[0]).name}”.`,
  rule: ({ why }) => `From the rule “${requirePresent(why.rules.find((rule) => rule.outcome === 'sets-category')).name}”.`,
  payee: ({ transaction }) =>
    `No scheduled payment or rule gives it one, so it took the category last used for “${getOriginalPayee(transaction)}”.`,
  hand: () => 'You chose this yourself, so scheduled payments and rules leave it alone. Choose no category to hand it back to them.',
  split: () => 'You split it yourself, so scheduled payments and rules leave it alone.',
  none: selectUncategorised,
  other: describeUnexplained,
};

export function getReasonFor({ accounts, ...facts }: ReasonInput): string {
  const { why, transaction } = facts;
  const account = accounts?.find((candidate) => candidate.id === transaction.transferAccountId);
  const spentOn = account?.pot?.spentOn;
  return account && hasText(spentOn) && spentOn === why.categoryId
    ? `Money put in ${account.name} counts as spent on this. You can change that on the pot’s page.`
    : getValue(REASONS, why.source)(facts);
}
