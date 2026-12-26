import type { BudgetInput } from '#src/budget/types.ts';
import type { RecurringTransaction } from '#src/matching.ts';
import type { Budgeted } from '#src/money-age.ts';
import type { Minor } from '#src/money.ts';
import type { IsoDate, Month } from '#src/month.ts';
import type { ScheduleMatch } from '#src/scheduled.ts';

export interface MadeUp {
  amount: Minor;
  by: IsoDate;
}

export interface ForecastEvent {
  date: IsoDate;
  name: string;
  amount: Minor;
  kind: 'scheduled' | 'target' | 'saving';
  recurringId: string | null;
  categoryId: string | null;
  late: boolean;
  target: Minor | null;
  funded: Minor | null;
  alreadySpent: Minor;
  catchUp: Minor;
  madeUp: MadeUp | null;
  fromSetAside: Minor;
  short: Minor;
  balance: Minor;
  setAside: Minor;
  age: number | null;
}

export interface ForecastDay {
  date: IsoDate;
  balance: Minor;
  setAside: Minor;
}

export interface ForecastMonth {
  month: Month;
  opening: Minor;
  income: Minor;
  bills: Minor;
  unfunded: Minor;
  alreadySpent: Minor;
  closing: Minor;
  setAside: Minor;
  lowest: ForecastDay;
  growth: Minor | null;
}

export type FundingGap = Pick<ForecastEvent, 'date' | 'name' | 'kind' | 'short'>;

export interface LowestTrend {
  from: Month;
  to: Month;
  start: Minor;
  end: Minor;
  perMonth: Minor;
}

export const BALANCE_MONTHS = 12;

export interface Forecast {
  from: IsoDate;
  to: IsoDate;
  opening: Minor;
  setAside: Minor;
  days: ForecastDay[];
  events: ForecastEvent[];
  months: ForecastMonth[];
  lowest: ForecastDay;
  firstShortDay: IsoDate | null;
  firstEmptyDay: IsoDate | null;
  shortPayments: ForecastEvent[];
  trend: LowestTrend | null;
  funding: { to: IsoDate; balances: boolean; gaps: FundingGap[]; trend: LowestTrend };
}

export interface ForecastInput {
  today: IsoDate;
  months?: number;
  between?: { from: IsoDate; to: IsoDate } | undefined;
  opening: Minor;
  recurring: readonly RecurringTransaction[];
  matches: readonly ScheduleMatch[];
  budget: BudgetInput;
  recent?: readonly { date: IsoDate; amount: Minor }[];
  budgeted?: readonly Budgeted[];
}
