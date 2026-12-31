import { requirePresent, sum, type BalanceReport, type Minor, type Month, type SpendingReport } from '@budget/core';

export interface FlowMonth {
  month: Month;
  income: Minor;
  spending: Minor;
  left: Minor;
}

export interface WorthMonth {
  month: Month;
  worth: Minor;
  change: Minor | null;
}

export const listStartedMonths = (months: readonly Month[], current: Month): Month[] => months.filter((month) => month <= current);

const addUpMonth = (rows: SpendingReport['rows'], index: number): Minor => sum(rows.map((row) => requirePresent(row.amounts.at(index))));

export const listFlows = ({ months, rows, income }: SpendingReport, current: Month): FlowMonth[] =>
  listStartedMonths(months, current).map((month, index) => {
    const [came, went] = [addUpMonth(income, index), addUpMonth(rows, index)];
    return { month, income: came, spending: went, left: came - went };
  });

const computeWorth = (accounts: BalanceReport['accounts'], index: number): Minor =>
  sum(accounts.map(({ balances }) => requirePresent(balances.at(index))));

export const listWorth = ({ months, accounts }: BalanceReport, current: Month): WorthMonth[] =>
  listStartedMonths(months, current).map((month, index) => {
    const worth = computeWorth(accounts, index);
    return { month, worth, change: index === 0 ? null : worth - computeWorth(accounts, index - 1) };
  });
