import { CHOOSE_DATE, ENTER_AMOUNT, ENTER_NAME } from '#src/lib/problem-texts.ts';
import type { IsoDate } from '@budget/core';
import type { PaymentFields } from './usePaymentFields.ts';

interface PaymentInput extends Pick<PaymentFields, 'name' | 'date' | 'until' | 'isOnce'> {
  amount: number;
  today: IsoDate;
}

const findDateProblem = ({ date, isOnce, today }: PaymentInput) => {
  if (!date) {
    return CHOOSE_DATE;
  }
  return isOnce && date < today ? 'Scenarios start from today, so choose a later date' : undefined;
};

export const findProblems = (input: PaymentInput) => ({
  name: input.name.trim() === '' ? ENTER_NAME : undefined,
  amount: input.amount === 0 ? ENTER_AMOUNT : undefined,
  date: findDateProblem(input),
  until: !input.isOnce && input.until && input.until < input.date ? 'It must end after the first payment' : undefined,
});
