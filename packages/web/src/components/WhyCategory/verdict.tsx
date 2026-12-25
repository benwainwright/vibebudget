import {
  type ScheduleOutcome,
  type RuleOutcome,
  type CategoryExplanation,
  type Transaction,
  type Account,
  originalPayee,
  required,
  valueFor,
  hasText,
} from '@budget/core';

export const SCHEDULE_OUTCOMES: Record<ScheduleOutcome, string> = {
  'sets-category': 'matches first and gives the category, so rules’ categories are ignored',
  'links-only': 'matches first and is linked, but has no category, so the rules decide',
  'earlier-schedule': 'matches too, but an earlier schedule claimed it',
};

export const RULE_OUTCOMES: Record<RuleOutcome, string> = {
  disabled: 'matches, but is turned off',
  'no-category': 'sets no category',
  'sets-category': 'is the first to match, so it sets the category',
  'schedule-first': 'matches, but the schedule’s category comes first',
  'earlier-rule': 'matches, but an earlier rule set the category',
  'same-account': 'matches, but would be a transfer to this same account, so it is skipped',
};

interface VerdictInput {
  why: CategoryExplanation;
  transaction: Transaction;
  name: (categoryId: string | null, transferAccountId?: string | null) => string;
  accounts: Account[] | undefined;
}

interface Facts extends Pick<VerdictInput, 'why' | 'transaction' | 'name'> {
  current: string;
}

const uncategorised = ({ why, name }: Facts) =>
  hasText(why.automaticCategoryId)
    ? `It has no category. The rules and schedules would now give it ${name(why.automaticCategoryId)}: Apply rules on the Rules page fills it in.`
    : 'It has no category: no schedule or rule matches, and its payee had no earlier category when it came in.';

const unexplained = ({ why, name, current }: Facts) =>
  hasText(why.automaticCategoryId)
    ? `${current} isn’t what the rules and schedules give it now (${name(why.automaticCategoryId)}): they have changed since it got it. Apply rules on the Rules page changes it.`
    : `No rule or schedule gives it ${current} now. It came from one that has since changed, from a move to or from a savings pot, or was chosen before the app noted who chose a category.`;

const VERDICTS: Record<CategoryExplanation['source'], (facts: Facts) => string> = {
  schedule: ({ why, current }) =>
    `The schedule “${required(why.schedules[0]).name}” gave it ${current}. A schedule’s category comes before any rule’s.`,
  rule: ({ why, current }) => `The rule “${required(why.rules.find((rule) => rule.outcome === 'sets-category')).name}” gave it ${current}.`,
  payee: ({ transaction, current }) =>
    `No schedule or rule gives it a category, so it took ${current}, the category last used for “${originalPayee(transaction)}”.`,
  hand: ({ current }) =>
    `You chose ${current} yourself, so rules and schedules leave it alone. Choose no category to hand it back to them.`,
  split: () => 'It was split across categories by hand.',
  none: uncategorised,
  other: unexplained,
};

export function verdict({ why, transaction, name, accounts }: VerdictInput): string {
  const current = name(why.categoryId, transaction.transferAccountId);
  const account = accounts?.find((candidate) => candidate.id === transaction.transferAccountId);
  const spentOn = account?.pot?.spentOn;
  return account && hasText(spentOn) && spentOn === why.categoryId
    ? `Money put in ${account.name} counts as spent on ${current}. You can change that on the pot’s page.`
    : valueFor(VERDICTS, why.source)({ why, transaction, name, current });
}
