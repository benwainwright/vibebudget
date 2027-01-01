import { addDays, type ExpectedPayment } from '@budget/core';
import { NEXT_WEEK, TODAY } from './sample-money.ts';

interface SamplePayment extends Partial<ExpectedPayment> {
  readonly name: string;
  readonly inDays: number;
  readonly amount: number | null;
  readonly categoryId: string | null;
}

const buildPayment = ({ inDays, categoryId, ...payment }: SamplePayment): ExpectedPayment => {
  const date = addDays(TODAY, inDays);
  return {
    recurringId: payment.name,
    date,
    due: date,
    status: inDays < 0 ? 'late' : 'due',
    splits: [],
    usual: { amount: payment.amount, categoryId, isSalary: categoryId === 'income' },
    ...payment,
  };
};

export const COMING_UP: ExpectedPayment[] = [
  buildPayment({ name: 'Phone Company', inDays: -3, amount: -1200, categoryId: 'power' }),
  buildPayment({ name: 'Water Company', inDays: 0, amount: -3150, categoryId: 'power' }),
  buildPayment({ name: 'Landlord', inDays: 1, amount: -95_000, categoryId: 'rent' }),
  buildPayment({ name: 'Veg box', inDays: 1, amount: -1850, categoryId: 'food' }),
  buildPayment({
    name: 'Power Company',
    inDays: 5,
    amount: -9700,
    categoryId: 'power',
    due: NEXT_WEEK,
    usual: { amount: -8500, categoryId: 'power', isSalary: false },
  }),
  buildPayment({ name: 'Window cleaner', inDays: 9, amount: null, categoryId: null }),
  buildPayment({ name: 'Film club with a name too long for a phone', inDays: 12, amount: -999, categoryId: 'fun' }),
  buildPayment({
    name: 'Employer',
    inDays: 20,
    amount: 250_000,
    categoryId: 'income',
    splits: [
      { categoryId: 'income', amount: 210_000 },
      { categoryId: 'holidays', amount: 40_000 },
    ],
    usual: { amount: 210_000, categoryId: 'income', isSalary: true },
  }),
  buildPayment({ name: 'Landlord', inDays: 32, amount: -95_000, categoryId: 'rent' }),
  buildPayment({ name: 'Veg box', inDays: 32, amount: -1850, categoryId: 'food' }),
  buildPayment({ name: 'Holiday cottage', inDays: 40, amount: -32_000, categoryId: 'holidays' }),
];
