import type { IsoDate } from '@budget/core';
import type { PaymentFields } from './usePaymentFields.ts';

interface PaymentInput extends Pick<PaymentFields, 'name' | 'date' | 'until' | 'isOnce'> {
  amount: number;
  today: IsoDate;
}

const dateProblem = ({ date, until, isOnce, today }: PaymentInput): string | null => {
  if (!date) {
    return 'Choose a date';
  }
  if (isOnce) {
    return date < today ? 'Scenarios start from today, so choose a later date' : null;
  }
  return until && until < date ? 'It must end after the first payment' : null;
};

export function findProblem(input: PaymentInput): string | null {
  if (input.name.trim() === '') {
    return 'Give it a name';
  }
  return input.amount === 0 ? 'Enter an amount, such as 46 or 12.50' : dateProblem(input);
}
