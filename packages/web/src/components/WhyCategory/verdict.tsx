import {
  type ScheduleOutcome,
  type RuleOutcome,
  type CategoryExplanation,
  type Transaction,
  type Account,
  type ScheduleStep,
  type RuleStep,
  originalPayee,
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

export function verdict({ why, transaction, name, accounts }: VerdictInput): string {
  const current = name(why.categoryId, transaction.transferAccountId);
  const pot = accounts?.find((account) => account.id === transaction.transferAccountId);
  if (pot?.pot?.spentOn && pot.pot.spentOn === why.categoryId) {
    return `Money put in ${pot.name} counts as spent on ${current}. You can change that on the pot’s page.`;
  }
  switch (why.source) {
    case 'schedule': {
      return `The schedule “${(why.schedules[0] as ScheduleStep).name}” gave it ${current}. A schedule’s category comes before any rule’s.`;
    }
    case 'rule': {
      return `The rule “${(why.rules.find((rule) => rule.outcome === 'sets-category') as RuleStep).name}” gave it ${current}.`;
    }
    case 'payee': {
      return `No schedule or rule gives it a category, so it took ${current}, the category last used for “${originalPayee(transaction)}”.`;
    }
    case 'hand': {
      return `You chose ${current} yourself, so rules and schedules leave it alone. Choose no category to hand it back to them.`;
    }
    case 'split': {
      return 'It was split across categories by hand.';
    }
    case 'none': {
      return why.automaticCategoryId
        ? `It has no category. The rules and schedules would now give it ${name(why.automaticCategoryId)}: Apply rules on the Rules page fills it in.`
        : 'It has no category: no schedule or rule matches, and its payee had no earlier category when it came in.';
    }
    case 'other': {
      return why.automaticCategoryId
        ? `${current} isn’t what the rules and schedules give it now (${name(why.automaticCategoryId)}): they have changed since it got it. Apply rules on the Rules page changes it.`
        : `No rule or schedule gives it ${current} now. It came from one that has since changed, from a move to or from a savings pot, or was chosen before the app noted who chose a category.`;
    }
  }
}
