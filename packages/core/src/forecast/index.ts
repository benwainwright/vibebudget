import { addMonths, lastDayOf, monthOf, monthRange, type IsoDate } from '../month.ts';
import { lowestOf, trendOf } from './lowest.ts';
import { summariseMonths } from './months.ts';
import { playForward, type PlayedForecast } from './play.ts';
import { BALANCE_MONTHS, type Forecast, type ForecastDay, type ForecastInput } from './types.ts';

export { BALANCE_MONTHS } from './types.ts';
export { onHand } from './on-hand.ts';
export type * from './types.ts';

const MIN_TREND_MONTHS = 2;

const later = (first: IsoDate, second: IsoDate): IsoDate => (first > second ? first : second);

interface FundingUntilInput {
  to: IsoDate;
  today: IsoDate;
  playedForecast: PlayedForecast;
}

function fundingUntil({ to, today, playedForecast: { events, days } }: FundingUntilInput): Forecast['funding'] {
  const gaps = events
    .filter((event) => event.short > 0 && event.date <= to)
    .map(({ date, name, kind, short }) => ({ date, name, kind, short }));
  const nextMonth = addMonths(monthOf(today), 1);
  const trend = trendOf(
    monthRange(nextMonth, monthOf(to)).map((month) => ({
      month,
      lowest: lowestOf(days.filter((day) => monthOf(day.date) === month)) as ForecastDay,
    })),
  );
  return { to, balances: gaps.length === 0 && trend.perMonth >= 0, gaps, trend };
}

interface DayBeforeInput {
  forecastInput: ForecastInput;
  from: IsoDate;
  playedForecast: PlayedForecast;
}

function dayBefore({
  forecastInput: { today, opening },
  from,
  playedForecast: { days, saved },
}: DayBeforeInput): Omit<ForecastDay, 'date'> {
  return from === today
    ? { balance: opening - saved, setAside: saved }
    : (days[days.findIndex((day) => day.date === from) - 1] as ForecastDay);
}

function trendAfter({ today, to, months }: { today: IsoDate; to: IsoDate; months: Forecast['months'] }): Forecast['trend'] {
  const whole = months.filter(({ month }) => month > monthOf(today) && lastDayOf(month) <= to);
  return whole.length < MIN_TREND_MONTHS ? null : trendOf(whole);
}

export function forecast(input: ForecastInput): Forecast {
  const { today, between } = input;
  const lastMonth = addMonths(monthOf(today), input.months ?? 0);
  const to = later(between?.to ?? lastDayOf(lastMonth), today);
  const from = later(between?.from ?? today, today);
  const balancedTo = lastDayOf(addMonths(monthOf(today), BALANCE_MONTHS));
  const played = playForward(input, later(to, balancedTo));
  const before = dayBefore({ forecastInput: input, from, playedForecast: played });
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
    trend: trendAfter({ today, to, months }),
    funding: fundingUntil({ to: balancedTo, today, playedForecast: played }),
  };
}
