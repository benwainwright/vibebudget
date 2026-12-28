import { sum, type Minor } from '#src/money.ts';
import { monthOf, type Month } from '#src/month.ts';
import { ruleOf, type TargetFunding, type TargetRule } from '#src/targets.ts';
import type { CategoryTarget, GivenUp, TargetSnooze } from '#src/types.ts';
import type { BudgetInput } from './types.ts';

interface TargetInInput {
  targets: readonly CategoryTarget[];
  categoryId: string;
  month: Month;
}

export function targetIn({ targets, categoryId, month }: TargetInInput): CategoryTarget | null {
  let found: CategoryTarget | null = null;
  for (const target of targets) {
    if (target.categoryId === categoryId && target.month <= month && (found === null || target.month > found.month)) {
      found = target;
    }
  }
  return found;
}

export const ruleFrom = (target: CategoryTarget | null): TargetRule | null =>
  target === null || target.amount === null ? null : ruleOf({ ...target, amount: target.amount });

interface IsSnoozedInput {
  snoozes: readonly TargetSnooze[] | undefined;
  categoryId: string;
  month: Month;
}

export const isSnoozed = ({ snoozes, categoryId, month }: IsSnoozedInput): boolean =>
  snoozes?.some((snooze) => snooze.categoryId === categoryId && snooze.month === month) ?? false;

interface AmountGivenUpInput {
  givenUp: readonly GivenUp[] | undefined;
  categoryId: string;
  month: Month;
}

export const amountGivenUp = ({ givenUp, categoryId, month }: AmountGivenUpInput): Minor =>
  givenUp?.find((each) => each.categoryId === categoryId && each.month === month)?.amount ?? 0;

interface PaidInCashInput {
  cash: BudgetInput['cash'];
  categoryId: string;
  month: Month;
}

function paidInCash({ cash = [], categoryId, month }: PaidInCashInput): Minor {
  const payments = cash.filter((entry) => entry.categoryId === categoryId && monthOf(entry.date) === month);
  return Math.max(0 - sum(payments.map(({ amount }) => amount)), 0);
}

export const askedLessIn = (
  { snoozes, givenUp, cash }: Pick<BudgetInput, 'snoozes' | 'givenUp' | 'cash'>,
  categoryId: string,
): Pick<Required<TargetFunding>, 'snoozedIn' | 'givenUpIn' | 'paidInCashIn'> => ({
  snoozedIn: (month) => isSnoozed({ snoozes, categoryId, month }),
  givenUpIn: (month) => amountGivenUp({ givenUp, categoryId, month }),
  paidInCashIn: (month) => paidInCash({ cash, categoryId, month }),
});
