import type { BudgetInput } from '../budget/index.ts';
import type { RecurringTransaction } from '../matching.ts';
import type { Budgeted } from '../money-age.ts';
import type { Minor } from '../money.ts';
import type { IsoDate, Month } from '../month.ts';
import type { ScheduleMatch } from '../scheduled.ts';

/** A line of the forecast's ledger: money expected in or out on a day. */
export interface ForecastEvent {
  date: IsoDate;
  name: string;
  /** Signed like a transaction: negative for money going out. */
  amount: Minor;
  /**
   * scheduled: from a schedule; target: a category's target falling due that
   * day; saving: a month's share of a longer target being put away. A saving
   * line is money in when auto budget takes some of it back.
   */
  kind: 'scheduled' | 'target' | 'saving';
  recurringId: string | null;
  categoryId: string | null;
  /** Its date has passed without it being seen, or the money for it being there, so it's expected now. */
  late: boolean;
  /** For a target or saving: what it asks for, as a negative amount; `amount` may be less when it isn't all funded. */
  target: Minor | null;
  /** For a target or saving: how much of it the budget has by then. */
  funded: Minor | null;
  /** How much of what a target is missing is because it's been spent already, rather than never funded. */
  alreadySpent: Minor;
  /** How much of a share missed earlier in the month this makes up. */
  catchUp: Minor;
  /** How much more it comes to, paid with what's set aside for longer targets: that left `balance` when it was put away. */
  fromSetAside: Minor;
  /**
   * How much of it nothing was budgeted for by the day it's due, or isn't on
   * hand. What a target has already spent was budgeted, so isn't in this, and
   * nor is what a share makes up later in its month.
   */
  short: Minor;
  /** Money on hand once it's gone through. */
  balance: Minor;
  /** What's then set aside for longer targets. */
  setAside: Minor;
  /**
   * How many days before this the money for it was budgeted, on average, each
   * pound counting the same. Null for money in, and when nothing was budgeted.
   */
  age: number | null;
}

export interface ForecastDay {
  date: IsoDate;
  /** Money on hand at the end of the day: what's in the accounts, less what's been set aside for longer targets. */
  balance: Minor;
  /** What's set aside for longer targets: with `balance`, all the money in the accounts. */
  setAside: Minor;
}

export interface ForecastMonth {
  month: Month;
  /** Money on hand at the start, or when the forecast starts if that's later. */
  opening: Minor;
  /** Scheduled money coming in. */
  income: Minor;
  /** Scheduled payments, targets spent and shares of longer ones put away, as a negative amount. */
  bills: Minor;
  /** What targets and payments asked for that the budget didn't have for them. */
  unfunded: Minor;
  /** How much of `unfunded` is because it's been spent already. */
  alreadySpent: Minor;
  closing: Minor;
  /** What's set aside for longer targets at the end. */
  setAside: Minor;
  /** The month's lowest point, counting the days before the forecast starts when what happened in them is known. */
  lowest: ForecastDay;
  /**
   * How far the month's lowest point is above the month before's: the buffer
   * it builds, or loses when negative. Null when the month before isn't known,
   * or the forecast ends partway through the month, with its lowest maybe to come.
   */
  growth: Minor | null;
}

/** A target or payment that isn't all funded. */
export type FundingGap = Pick<ForecastEvent, 'date' | 'name' | 'kind' | 'short'>;

/** The straight line that best fits what's lowest on hand in each of some months. */
export interface LowestTrend {
  /** The first and last month it's worked out from. */
  from: Month;
  to: Month;
  /** Where the line is in those two. */
  start: Minor;
  end: Minor;
  /** How much it rises each month, to the nearest pound. Negative when it falls. */
  perMonth: Minor;
}

/** How far ahead the budget has to balance, in months after this one. */
export const BALANCE_MONTHS = 12;

export interface Forecast {
  from: IsoDate;
  to: IsoDate;
  /** Everything in the accounts on the budget as it starts. */
  opening: Minor;
  /** How much of that is already set aside for longer targets, so isn't on hand. */
  setAside: Minor;
  days: ForecastDay[];
  /** The ledger: what's expected in and out, in order. The rest is worked out from it. */
  events: ForecastEvent[];
  months: ForecastMonth[];
  lowest: ForecastDay;
  /** The first day bills would need money set aside for longer targets, or null if they never do. */
  firstShortDay: IsoDate | null;
  /** The first day the accounts drop below zero, counting what's set aside too, or null if they never do. */
  firstEmptyDay: IsoDate | null;
  /** Payments there wouldn't be enough for without using what's set aside for longer targets. */
  shortPayments: ForecastEvent[];
  /** How the lowest on hand each month is moving over the whole months forecast after this one, or null with fewer than two. */
  trend: LowestTrend | null;
  /**
   * Whether the budget balances: it does when every target and payment up to
   * `to` is funded, so there are no `gaps`, and the lowest on hand each month
   * isn't falling. That's the next twelve months, whichever days are forecast.
   */
  funding: { to: IsoDate; balances: boolean; gaps: FundingGap[]; trend: LowestTrend };
}

export interface ForecastInput {
  today: IsoDate;
  /** Forecasts this many whole months after the current one, none if left out, unless `between` says otherwise. */
  months?: number;
  /** The days to forecast, both included. Any before today are left out. */
  between?: { from: IsoDate; to: IsoDate };
  /** Money in the accounts on the budget now. */
  opening: Minor;
  recurring: readonly RecurringTransaction[];
  matches: readonly ScheduleMatch[];
  /** The budget as it stands, which the forecast plays forward. */
  budget: BudgetInput;
  /**
   * Money in and out of the accounts on the budget from the start of last
   * month, which tells what was on hand each day before today.
   */
  recent?: readonly { date: IsoDate; amount: Minor }[];
  /** The days money was budgeted, as far as they're known, to tell how old it is. */
  budgeted?: readonly Budgeted[];
}
