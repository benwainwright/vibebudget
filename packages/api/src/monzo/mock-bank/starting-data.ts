import type { MonzoPot } from '#src/monzo/types.ts';
import type { NewTransaction } from './mock-monzo.ts';
import { potMove } from './pot-accounts.ts';

const FOUR_DAYS_AGO = -4;
const THREE_DAYS_AGO = -3;
const TWO_DAYS_AGO = -2;
const YESTERDAY = -1;

export const startingPots = (): MonzoPot[] => [
  { id: 'pot_mock_holiday', name: 'Holiday', balance: 10_000, currency: 'GBP', deleted: false },
  { id: 'pot_mock_bills', name: 'Bills', balance: 0, currency: 'GBP', deleted: false },
  { id: 'pot_mock_later', name: 'Later', balance: 0, currency: 'GBP', deleted: false },
  { id: 'pot_mock_old', name: 'Old pot', balance: 0, currency: 'GBP', deleted: true },
];

export const startingTransactions = (daysFromNow: (days: number) => string): NewTransaction[] => [
  {
    created: daysFromNow(FOUR_DAYS_AGO),
    amount: 200_000,
    description: 'ACME PAYROLL',
    counterparty: { name: 'ACME Payroll' },
  },
  {
    created: daysFromNow(THREE_DAYS_AGO),
    amount: -95_000,
    description: 'LANDLORD LTD',
    counterparty: { name: 'Landlord Ltd' },
  },
  {
    created: daysFromNow(TWO_DAYS_AGO),
    amount: -4210,
    description: 'GROCER & CO LONDON',
    merchant: { name: 'Grocer & Co' },
  },
  {
    created: daysFromNow(YESTERDAY),
    amount: -10_000,
    description: 'pot_mock_holiday',
    metadata: potMove('pot_mock_holiday'),
  },
  {
    created: daysFromNow(YESTERDAY),
    amount: -2500,
    description: 'GADGET SHOP',
    merchant: { name: 'Gadget Shop' },
    decline_reason: 'INSUFFICIENT_FUNDS',
  },
  {
    created: daysFromNow(0),
    amount: -350,
    description: 'COFFEE CART',
    merchant: { name: 'Coffee Cart' },
    settled: '',
  },
];
