import { addMonths, lastDayOf, monthOf, monthRange, type IsoDate } from '../month.ts';
import { lowestOf, trendOf } from './lowest.ts';
import { summariseMonths } from './months.ts';
import { playForward, type PlayedForecast } from './play.ts';
import { BALANCE_MONTHS, type Forecast, type ForecastDay, type ForecastInput } from './types.ts';

export { BALANCE_MONTHS } from './types.ts';
export { onHand } from './on-hand.ts';
export type * from './types.ts';

/** A trend needs at least two months to run through. */
const MIN_TREND_MONTHS = 2;

const later = (a: IsoDate, b: IsoDate): IsoDate => (a > b ? a : b);

/** Whether every target and payment up to a day is funded, and the lowest on hand isn't falling by then. */
function fundingUntil(to: IsoDate, today: IsoDate, { events, days }: PlayedForecast): Forecast['funding'] {
  const gaps = events
    .filter((event) => event.short > 0 && event.date <= to)
    .map(({ date, name, kind, short }) => ({ date, name, kind, short }));
  const trend = trendOf(
    monthRange(addMonths(monthOf(today), 1), monthOf(to)).map((month) => ({
      month,
      lowest: lowestOf(days.filter((day) => monthOf(day.date) === month)) as ForecastDay,
    })),
  );
  return { to, balances: gaps.length === 0 && trend.perMonth >= 0, gaps, trend };
}

/** What's on hand and set aside going into the first day forecast. */
function dayBefore({ today, opening }: ForecastInput, from: IsoDate, { days, saved }: PlayedForecast): Omit<ForecastDay, 'date'> {
  if (from === today) return { balance: opening - saved, setAside: saved };
  return days[days.findIndex((day) => day.date === from) - 1] as ForecastDay;
}

/** The trend over the whole months after this one, whose days gone by are partly estimated, and what's in it now may be all but spent. */
function trendAfter(today: IsoDate, to: IsoDate, months: Forecast['months']): Forecast['trend'] {
  const whole = months.filter(({ month }) => month > monthOf(today) && lastDayOf(month) <= to);
  return whole.length < MIN_TREND_MONTHS ? null : trendOf(whole);
}

/**
 * Money on hand each day, as a ledger of what's expected in and out from
 * today. It starts from everything in the accounts on the budget, less what's
 * already been put away for longer targets, then:
 *
 * - Ready to Assign is shared out today, as auto budget would.
 * - Scheduled payments in and out land on their dates. One that's late (not
 *   seen, up to a month back) is expected today; ones already seen are
 *   already in the balance. Each scheduled income is shared out with auto
 *   budget on the day it comes, once the day's money in is all in.
 * - A category with scheduled payments out spends only those: the money it
 *   holds may be set aside for a bill early next month. From the month after
 *   the last of them, it spends its target instead.
 * - A target that comes round at least monthly is spent each time it falls
 *   due: as much of it as the category has by then. It isn't due in a month it's
 *   snoozed.
 * - A longer target (one that comes round less than monthly, or once) puts
 *   away its share each month, on the day of the month it's due. That counts
 *   as spent, so it isn't mistaken for a buffer, and the target itself falling
 *   due isn't in the ledger. If its share is only funded later in the month,
 *   it goes then.
 * - A scheduled payment from a category with a longer target is paid with this
 *   month's money first, then with what was put away for it, which has left
 *   the ledger already. One paid for entirely that way isn't in it.
 *
 * On a day, money in comes before money out.
 *
 * Each payment also says how old the money for it is; see money-age.ts.
 */
export function forecast(input: ForecastInput): Forecast {
  const { today, between } = input;
  const to = later(between?.to ?? lastDayOf(addMonths(monthOf(today), input.months ?? 0)), today);
  const from = later(between?.from ?? today, today);
  const balancedTo = lastDayOf(addMonths(monthOf(today), BALANCE_MONTHS));
  const played = playForward(input, later(to, balancedTo));
  const before = dayBefore(input, from, played);
  const days = played.days.filter((day) => day.date >= from && day.date <= to);
  const events = played.events.filter((event) => event.date >= from && event.date <= to);
  const known = [...played.past, ...played.days.filter((day) => day.date <= to)];
  const months = summariseMonths({ from, to, days, events, known, before });
  return {
    from,
    to,
    opening: before.balance + before.setAside,
    setAside: before.setAside,
    days,
    events,
    months,
    lowest: lowestOf(days) as ForecastDay,
    firstShortDay: days.find((day) => day.balance < 0)?.date ?? null,
    firstEmptyDay: days.find((day) => day.balance + day.setAside < 0)?.date ?? null,
    shortPayments: events.filter((event) => event.amount < 0 && event.balance < 0),
    trend: trendAfter(today, to, months),
    funding: fundingUntil(balancedTo, today, played),
  };
}
