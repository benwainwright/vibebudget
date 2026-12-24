import { addDays, monthOf, monthRange, type Forecast, type ForecastEvent, type IsoDate, type LowestTrend, type Month } from '@budget/core';
import { Card, Flex, Grid, Typography } from 'antd';
import type { ReactNode } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { days, formatDate, money, monthLabel, shortMonth, whole } from '../format.ts';
import { Muted } from '../ui.tsx';

const ON_HAND = '#1677ff';
const SET_ASIDE = '#d46b08';
const AGE = '#1677ff';
const TREND = 'rgba(0,0,0,0.65)';
const BELOW_ZERO = '#ff4d4f';

const HEIGHT = 260;
const MARGIN = { top: 16, right: 16, bottom: 0, left: 0 };
const GRID = 'rgba(0,0,0,0.06)';
const AXIS = { tickLine: false, tick: { fontSize: 12, fill: 'rgba(0,0,0,0.55)' }, tickMargin: 8 };
const X_AXIS = { ...AXIS, axisLine: { stroke: 'rgba(0,0,0,0.15)' }, interval: 0 };
const Y_AXIS = { ...AXIS, axisLine: false, width: 'auto' as const, interval: 0 };
const POUND = 100;
const CROSSHAIR = { stroke: 'rgba(0,0,0,0.25)', strokeWidth: 1 };

/** To the nearest pound, where there's little room. */
const pounds = (amount: number) => whole(Math.round(amount / 100) * 100);

/** Round numbers up the side of a chart, from just below its lowest value (or zero) to just above its highest, at most seven. */
export function scale(values: readonly number[], smallest: number): { ticks: number[]; domain: [number, number] } {
  const top = Math.max(0, ...values);
  const bottom = Math.min(0, ...values);
  const least = Math.max((top - bottom) / 5, smallest);
  const power = 10 ** Math.floor(Math.log10(least));
  const step = ([1, 2, 5].find((digit) => digit * power >= least) ?? 10) * power;
  const [from, to] = [Math.floor(bottom / step), Math.max(Math.ceil(top / step), 1)];
  return { ticks: Array.from({ length: to - from + 1 }, (_, index) => (from + index) * step), domain: [from * step, to * step] };
}

/** One of the forecast's charts, with what it shows above it. */
function Chart({ title, note, legend, children }: { title: string; note: string; legend?: ReactNode; children: ReactNode }) {
  return (
    <Card size="small" styles={{ body: { padding: 16 } }}>
      <Flex vertical gap={12}>
        <Flex justify="space-between" align="start" gap={8} wrap>
          <Flex vertical>
            <Typography.Text strong>{title}</Typography.Text>
            <Muted small>{note}</Muted>
          </Flex>
          {legend}
        </Flex>
        <div role="group" aria-label={title}>
          <ResponsiveContainer width="100%" height={HEIGHT}>
            {children}
          </ResponsiveContainer>
        </div>
      </Flex>
    </Card>
  );
}

const Key = ({
  colour,
  dot = false,
  dashed = false,
  children,
}: {
  colour: string;
  dot?: boolean;
  dashed?: boolean;
  children: ReactNode;
}) => (
  <Flex align="center" gap={6}>
    <span
      aria-hidden
      style={
        dashed
          ? { width: 14, borderTop: `2px dashed ${colour}`, flex: 'none' }
          : { width: dot ? 5 : 12, height: dot ? 5 : 3, borderRadius: 3, background: colour, opacity: dot ? 0.5 : 1, flex: 'none' }
      }
    />
    <span>{children}</span>
  </Flex>
);

/** What a chart says about the point being pointed at. */
function Details({ title, rows, children }: { title: string; rows: { name: ReactNode; value: string }[]; children?: ReactNode }) {
  return (
    <div className="chart-details">
      <Typography.Text strong>{title}</Typography.Text>
      {rows.map((row, index) => (
        <Flex key={index} justify="space-between" gap={16}>
          {row.name}
          <span className="num">{row.value}</span>
        </Flex>
      ))}
      {children}
    </div>
  );
}

/** Shows details of whichever of the chart's rows is pointed at. */
const pointing =
  <Row,>(render: (row: Row) => ReactNode) =>
  ({ active, payload }: Pick<TooltipContentProps, 'active' | 'payload'>) => {
    const row = payload[0]?.payload as Row | undefined;
    return active && row ? render(row) : null;
  };

/** Which months to label, so labels don't run into each other: evenly spaced, and counted from January, which says the year. */
function useLabelled(months: readonly Month[]): Month[] {
  const room = Grid.useBreakpoint().sm === false ? 6 : 14;
  const apart = [1, 2, 3, 4, 6].find((step) => months.length / step <= room) ?? 12;
  return months.filter((month) => (Number(month.slice(5)) - 1) % apart === 0);
}

/** The 1st of each month to label along a chart with a point a day, but for the month it starts partway through. */
function useLabelledDays({ from, to }: Forecast): IsoDate[] {
  return useLabelled(monthRange(monthOf(from), monthOf(to)))
    .map((month) => `${month}-01`)
    .filter((date) => date >= from);
}

/** Money on hand and set aside each day. On hand turns red where it's below zero. */
function BalanceChart({ forecast }: { forecast: Forecast }) {
  const ticks = useLabelledDays(forecast);
  const balances = forecast.days.map((day) => day.balance);
  const [top, bottom] = [Math.max(...balances), Math.min(...balances)];
  // Where zero comes in the line's own height, from the top.
  const zero = top <= 0 ? 0 : bottom >= 0 ? 1 : top / (top - bottom);
  const stops = (above: number, below: number) => [
    <stop key="above" offset={zero} stopColor={ON_HAND} stopOpacity={above} />,
    <stop key="below" offset={zero} stopColor={BELOW_ZERO} stopOpacity={below} />,
  ];
  return (
    <Chart
      title="Money on hand and set aside"
      note="At the end of each day"
      legend={
        <Flex gap={16} style={{ fontSize: 12 }}>
          <Key colour={ON_HAND}>On hand</Key>
          <Key colour={SET_ASIDE}>Set aside</Key>
        </Flex>
      }
    >
      <ComposedChart data={forecast.days} margin={MARGIN}>
        <defs>
          <linearGradient id="on-hand-line" x1="0" y1="0" x2="0" y2="1">
            {stops(1, 1)}
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="date" ticks={ticks} tickFormatter={monthLabel} {...X_AXIS} />
        <YAxis {...scale([...balances, ...forecast.days.map((day) => day.setAside)], POUND)} tickFormatter={whole} {...Y_AXIS} />
        {bottom < 0 && <ReferenceLine y={0} stroke="rgba(0,0,0,0.35)" />}
        <Tooltip
          cursor={CROSSHAIR}
          position={{ y: 0 }}
          content={pointing<Forecast['days'][number]>((day) => (
            <Details
              title={formatDate(day.date)}
              rows={[
                { name: <Key colour={day.balance < 0 ? BELOW_ZERO : ON_HAND}>On hand</Key>, value: money(day.balance) },
                { name: <Key colour={SET_ASIDE}>Set aside</Key>, value: money(day.setAside) },
              ]}
            />
          ))}
        />
        <Area
          dataKey="balance"
          type="stepAfter"
          // A gradient can't be drawn along a flat line, which has no height.
          stroke={bottom >= 0 ? ON_HAND : top <= 0 ? BELOW_ZERO : 'url(#on-hand-line)'}
          strokeWidth={2}
          strokeLinejoin="round"
          fill={bottom >= 0 ? ON_HAND : top <= 0 ? BELOW_ZERO : 'url(#on-hand-line)'}
          fillOpacity={0.08}
          activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2, fill: ON_HAND }}
          isAnimationActive={false}
        />
        <Line
          dataKey="setAside"
          type="stepAfter"
          stroke={SET_ASIDE}
          strokeWidth={2}
          strokeLinejoin="round"
          dot={false}
          activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </ComposedChart>
    </Chart>
  );
}

/** Which way the trend goes, and how fast. */
const direction = ({ perMonth }: LowestTrend) =>
  perMonth === 0 ? 'flat' : `${perMonth > 0 ? 'up' : 'down'} ${whole(Math.abs(perMonth))} a month`;

/** A bar a month for the least there'd be on hand in it, red below zero, and the line of best fit through them. This month is left out, as part of it has gone. */
function LowestChart({ forecast }: { forecast: Forecast }) {
  const narrow = Grid.useBreakpoint().sm === false;
  const { trend, funding } = forecast;
  // The balance's trend starts next month.
  const ahead = forecast.months.filter(({ month }) => month >= funding.trend.from);
  const ticks = useLabelled(ahead.map(({ month }) => month));
  const trended = trend ? monthRange(trend.from, trend.to) : [];
  const months = ahead.map(({ month, lowest }) => ({
    ...lowest,
    month,
    trend:
      trend && trended.includes(month) ? trend.start + ((trend.end - trend.start) * trended.indexOf(month)) / (trended.length - 1) : null,
    fill: lowest.balance < 0 ? BELOW_ZERO : ON_HAND,
  }));
  if (months.length === 0) return null;
  return (
    <Chart
      title="Lowest on hand each month"
      note="The least there’d be at the end of any day"
      legend={
        trend && (
          <Flex gap={16} style={{ fontSize: 12 }}>
            <Key colour={ON_HAND}>Lowest</Key>
            <Key colour={TREND} dashed>
              Trend, {direction(trend)}
            </Key>
          </Flex>
        )
      }
    >
      <ComposedChart data={months} margin={MARGIN}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="month" ticks={ticks} tickFormatter={(month: string) => monthLabel(`${month}-01`)} {...X_AXIS} />
        <YAxis
          {...scale(
            months.flatMap((month) => [month.balance, month.trend ?? 0]),
            POUND,
          )}
          tickFormatter={whole}
          {...Y_AXIS}
        />
        {months.some((month) => month.balance < 0) && <ReferenceLine y={0} stroke="rgba(0,0,0,0.35)" />}
        <Tooltip
          cursor={{ fill: 'rgba(0,0,0,0.04)' }}
          content={pointing<(typeof months)[number]>((month) => (
            <Details
              title={shortMonth(month.month)}
              rows={[
                { name: `Lowest, on ${formatDate(month.date)}`, value: money(month.balance) },
                { name: 'Set aside then', value: money(month.setAside) },
                ...(month.trend === null ? [] : [{ name: 'Trend', value: pounds(month.trend) }]),
              ]}
            />
          ))}
        />
        <Bar dataKey="balance" maxBarSize={40} radius={[4, 4, 0, 0]} isAnimationActive={false}>
          {months.length <= (narrow ? 5 : 14) && (
            <LabelList
              dataKey="balance"
              position="top"
              formatter={(value) => pounds(value as number)}
              fontSize={12}
              fill="rgba(0,0,0,0.75)"
              // Edged in white, so they can be read where the trend crosses them.
              stroke="#fff"
              strokeWidth={4}
              strokeLinejoin="round"
              paintOrder="stroke"
            />
          )}
        </Bar>
        <Line
          dataKey="trend"
          stroke={TREND}
          strokeWidth={2}
          strokeDasharray="6 4"
          dot={false}
          activeDot={false}
          isAnimationActive={false}
        />
      </ComposedChart>
    </Chart>
  );
}

/** The most payments listed for a day, so the list doesn't cover the chart. */
const MOST_PAYMENTS = 6;

type Paid = ForecastEvent & { age: number };

/** How old the money for some payments is, on average, each pound counting the same. */
const averageAge = (paid: readonly Paid[]) =>
  paid.reduce((sum, event) => sum + event.age * event.amount, 0) / paid.reduce((sum, event) => sum + event.amount, 0);

/** How many days' payments the line averages, so that it shows how the age is moving rather than where each month's pay day is. */
const AVERAGED_DAYS = 30;

/** How old the money for each day's payments is, and the average as it goes. */
function AgeChart({ forecast }: { forecast: Forecast }) {
  const ticks = useLabelledDays(forecast);
  const byDay = new Map<IsoDate, Paid[]>();
  for (const event of forecast.events) {
    if (event.age !== null) byDay.set(event.date, [...(byDay.get(event.date) ?? []), event as Paid]);
  }
  if (byDay.size === 0) return null;
  const data = [...byDay].map(([date, paid]) => {
    const since = addDays(date, 1 - AVERAGED_DAYS);
    const recent = [...byDay].flatMap(([day, payments]) => (day >= since && day <= date ? payments : []));
    return { date, time: Date.parse(date), paid, age: averageAge(paid), average: averageAge(recent) };
  });
  return (
    <Chart
      title="Age of money"
      note="Days between money being budgeted and spent"
      legend={
        <Flex gap={16} style={{ fontSize: 12 }}>
          <Key colour={AGE}>Average over {AVERAGED_DAYS} days</Key>
          <Key colour={AGE} dot>
            Each day’s payments
          </Key>
        </Flex>
      }
    >
      <LineChart data={data} margin={MARGIN}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis
          dataKey="time"
          type="number"
          domain={[Date.parse(forecast.from), Date.parse(forecast.to)]}
          ticks={ticks.map((date) => Date.parse(date))}
          tickFormatter={(time: number) => monthLabel(new Date(time).toISOString().slice(0, 10))}
          {...X_AXIS}
        />
        <YAxis
          {...scale(
            data.map((day) => day.age),
            1,
          )}
          tickFormatter={days}
          {...Y_AXIS}
        />
        <Tooltip
          cursor={CROSSHAIR}
          position={{ y: 0 }}
          content={pointing<(typeof data)[number]>(({ date, paid, age, average }) => (
            <Details
              title={`${formatDate(date)}: ${days(Math.round(age))} old`}
              rows={paid.slice(0, MOST_PAYMENTS).map((event) => ({ name: event.name, value: days(event.age) }))}
            >
              {paid.length > MOST_PAYMENTS && <Muted small>and {paid.length - MOST_PAYMENTS} more</Muted>}
              <Muted small>
                Average over {AVERAGED_DAYS} days: {days(Math.round(average))}
              </Muted>
            </Details>
          ))}
        />
        <Line
          dataKey="age"
          stroke="none"
          dot={{ r: 2, stroke: 'none', fill: AGE, fillOpacity: 0.35 }}
          activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2, fill: AGE }}
          isAnimationActive={false}
        />
        <Line
          dataKey="average"
          type="monotone"
          stroke={AGE}
          strokeWidth={2}
          strokeLinejoin="round"
          dot={false}
          activeDot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </Chart>
  );
}

/** The forecast's charts. Kept apart from the rest of the page, as the charting library is only loaded for them. */
export default function ForecastCharts({ forecast }: { forecast: Forecast }) {
  return (
    <>
      <BalanceChart forecast={forecast} />
      <LowestChart forecast={forecast} />
      <AgeChart forecast={forecast} />
    </>
  );
}
