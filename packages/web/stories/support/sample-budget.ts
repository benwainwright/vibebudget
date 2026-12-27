import {
  billsAtRisk,
  billsDue,
  computeBudget,
  forecast,
  payPeriod,
  upcomingPayments,
  withScheduled,
  type Dashboard,
  type ToCategorise,
} from '@budget/core';
import {
  BUDGET,
  CURRENT_ACCOUNT,
  PENDING,
  SCHEDULES,
  THIS_MONTH,
  TODAY,
  TRANSACTIONS,
  YESTERDAY,
} from './sample-money.ts';

const MATCHES = [{ recurringId: 'rent', date: `${THIS_MONTH}-01` }];
export const PERIOD = payPeriod(SCHEDULES, TODAY);
const DUE = { recurring: SCHEDULES, matches: MATCHES, period: PERIOD, today: TODAY };

export const budgetIn = (month: string) =>
  withScheduled({ ...DUE, budget: computeBudget({ input: BUDGET, month, current: THIS_MONTH }) });

export const THIS_BUDGET = budgetIn(THIS_MONTH);

export const FORECAST = forecast({
  today: TODAY,
  months: 12,
  opening: CURRENT_ACCOUNT.balance,
  recurring: SCHEDULES,
  matches: MATCHES,
  budget: BUDGET,
});

export const UPCOMING = upcomingPayments(DUE);

export const DASHBOARD: Dashboard = {
  period: PERIOD,
  billsAtRisk: billsAtRisk({ ...DUE, budget: THIS_BUDGET }),
  billsDue: billsDue({ ...DUE, budget: THIS_BUDGET }),
  upcoming: UPCOMING,
  toCategorise: [],
  recent: [PENDING, ...TRANSACTIONS],
  month: THIS_MONTH,
};

export const TO_CATEGORISE: ToCategorise = {
  key: 'coffee',
  accountId: CURRENT_ACCOUNT.id,
  importId: null,
  date: YESTERDAY,
  amount: -380,
  payee: 'Coffee House',
  memo: '',
};
