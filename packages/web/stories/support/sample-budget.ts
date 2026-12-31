import {
  listBillsAtRisk,
  listBillsDue,
  computeBudget,
  computeForecast,
  payPeriod,
  listUpcomingPayments,
  withScheduled,
  type Dashboard,
  type ToCategorise,
} from '@budget/core';
import { BUDGET, CURRENT_ACCOUNT, PENDING, SCHEDULES, THIS_MONTH, TODAY, TRANSACTIONS, YESTERDAY } from './sample-money.ts';

const MATCHES = [{ recurringId: 'rent', date: `${THIS_MONTH}-01` }];
export const PERIOD = payPeriod(SCHEDULES, TODAY);
const DUE = { recurring: SCHEDULES, matches: MATCHES, period: PERIOD, today: TODAY };

export const readBudget = (month: string) =>
  withScheduled({ ...DUE, budget: computeBudget({ input: BUDGET, month, current: THIS_MONTH }) });

export const THIS_BUDGET = readBudget(THIS_MONTH);

export const FORECAST = computeForecast({
  today: TODAY,
  months: 12,
  opening: CURRENT_ACCOUNT.balance,
  recurring: SCHEDULES,
  matches: MATCHES,
  budget: BUDGET,
});

export const UPCOMING = listUpcomingPayments(DUE);

export const DASHBOARD: Dashboard = {
  period: PERIOD,
  billsAtRisk: listBillsAtRisk({ ...DUE, budget: THIS_BUDGET }),
  billsDue: listBillsDue({ ...DUE, budget: THIS_BUDGET }),
  upcoming: UPCOMING,
  toCategorise: [],
  recent: [PENDING, ...TRANSACTIONS],
  month: THIS_MONTH,
};

export const TO_CATEGORISE: ToCategorise = {
  key: 'coffee',
  accountId: CURRENT_ACCOUNT.id,
  pending: false,
  date: YESTERDAY,
  amount: -380,
  payee: 'Coffee House',
  memo: '',
};
