import { requirePresent } from '#src/lookup.ts';
import { addMonths, getLastDayOf, getMonthOf, listMonths, type IsoDate } from '#src/month.ts';
import { findLowestOf, buildTrendOf } from './lowest.ts';
import { summariseMonths } from './months.ts';
import { playForward, type PlayedForecast } from './play.ts';
import { BALANCE_MONTHS, type Forecast, type ForecastDay, type ForecastInput } from './types.ts';

const MIN_TREND_MONTHS = 2;

const pickLater = (first: IsoDate, second: IsoDate): IsoDate => (first > second ? first : second);

interface FundingUntilInput {
  to: IsoDate;
  today: IsoDate;
  playedForecast: PlayedForecast;
}

function summariseFundingUntil({ to, today, playedForecast: { events, days } }: FundingUntilInput): Forecast['funding'] {
  const gaps = events
    .filter((event) => event.short > 0 && event.date <= to)
    .map(({ date, name, kind, short }) => ({ date, name, kind, short }));
  const nextMonth = addMonths(getMonthOf(today), 1);
  const trend = buildTrendOf(
    listMonths(nextMonth, getMonthOf(to)).map((month) => ({
      month,
      lowest: requirePresent(findLowestOf(days.filter((day) => getMonthOf(day.date) === month))),
    })),
  );
  return { to, balances: gaps.length === 0 && trend.perMonth >= 0, gaps, trend };
}

interface DayBeforeInput {
  forecastInput: ForecastInput;
  from: IsoDate;
  playedForecast: PlayedForecast;
}

function findDayBefore({
  forecastInput: { today, opening },
  from,
  playedForecast: { days, saved },
}: DayBeforeInput): Omit<ForecastDay, 'date'> {
  return from === today
    ? { balance: opening - saved, setAside: saved }
    : requirePresent(days[days.findIndex((day) => day.date === from) - 1]);
}

function findTrendAfter({ today, to, months }: { today: IsoDate; to: IsoDate; months: Forecast['months'] }): Forecast['trend'] {
  const whole = months.filter(({ month }) => month > getMonthOf(today) && getLastDayOf(month) <= to);
  return whole.length < MIN_TREND_MONTHS ? null : buildTrendOf(whole);
}

export function computeForecast(input: ForecastInput): Forecast {
  const { today, between } = input;
  const lastMonth = addMonths(getMonthOf(today), input.months ?? 0);
  const to = pickLater(between?.to ?? getLastDayOf(lastMonth), today);
  const from = pickLater(between?.from ?? today, today);
  const balancedTo = getLastDayOf(addMonths(getMonthOf(today), BALANCE_MONTHS));
  const played = playForward(input, pickLater(to, balancedTo));
  const before = findDayBefore({ forecastInput: input, from, playedForecast: played });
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
    lowest: requirePresent(findLowestOf(days)),
    firstShortDay: days.find((day) => day.balance < 0)?.date ?? null,
    firstEmptyDay: days.find((day) => day.balance + day.setAside < 0)?.date ?? null,
    shortPayments: events.filter((event) => event.amount < 0 && event.balance < 0),
    trend: findTrendAfter({ today, to, months }),
    funding: summariseFundingUntil({ to: balancedTo, today, playedForecast: played }),
  };
}
