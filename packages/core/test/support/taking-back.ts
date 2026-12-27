import type { autoBudget } from '#src/index.ts';
import { type RecurringTransaction } from '#src/index.ts';
import { schedule } from './auto-budget.ts';

export const takenBack = (result: ReturnType<typeof autoBudget>) =>
  result.steps
    .filter((step) => step.reason.kind === 'overfunded')
    .map((step) => [step.categoryId, step.amount]);

export const december = (categoryId: string, amount: number) => ({
  month: '2026-12',
  categoryId,
  amount,
});

export const bill = ({
  id,
  anchorDate,
  more = {},
}: {
  id: string;
  anchorDate: string;
  more?: Partial<RecurringTransaction>;
}) => schedule(id, { categoryId: 'subs', amount: -1000, anchorDate, ...more });

export const january = (amount: number) => [{ month: '2027-01', categoryId: 'subs', amount }];
