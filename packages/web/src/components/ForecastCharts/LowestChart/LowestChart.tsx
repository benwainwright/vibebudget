import { type LowestTrend, type Forecast, monthRange } from '@budget/core';
import { whole, monthLabel, shortMonth, formatDate, money } from '../../../lib/format.ts';
import { Grid, Flex } from 'antd';
import { useLabelled } from '../useLabelled.ts';
import { BELOW_ZERO, ON_HAND, TREND, MARGIN, GRID, X_AXIS, POUND, Y_AXIS, pounds } from '../chart-style.ts';
import { Chart } from '../Chart/Chart.tsx';
import { Key } from '../Key/Key.tsx';
import { ComposedChart, CartesianGrid, XAxis, YAxis, ReferenceLine, Tooltip, Bar, LabelList, Line } from 'recharts';
import { scale } from '../scale.ts';
import { pointing } from '../pointing.tsx';
import { Details } from '../Details/Details.tsx';

const direction = ({ perMonth }: LowestTrend) =>
  perMonth === 0 ? 'flat' : `${perMonth > 0 ? 'up' : 'down'} ${whole(Math.abs(perMonth))} a month`;

export function LowestChart({ forecast }: { forecast: Forecast }) {
  const isNarrow = Grid.useBreakpoint().sm === false;
  const { trend, funding } = forecast;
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
          {months.length <= (isNarrow ? 5 : 14) && (
            <LabelList
              dataKey="balance"
              position="top"
              formatter={(value) => pounds(value as number)}
              fontSize={12}
              fill="rgba(0,0,0,0.75)"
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
