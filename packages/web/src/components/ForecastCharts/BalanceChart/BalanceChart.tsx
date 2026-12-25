import type { Forecast } from '@budget/core';
import { useLabelledDays } from '../useLabelled.ts';
import { ON_HAND, BELOW_ZERO, SET_ASIDE, MARGIN, GRID, X_AXIS, POUND, Y_AXIS, CROSSHAIR } from '../chart-style.ts';
import { Chart } from '../Chart/Chart.tsx';
import { Flex } from 'antd';
import { Key } from '../Key/Key.tsx';
import { ComposedChart, CartesianGrid, XAxis, YAxis, ReferenceLine, Tooltip, Area, Line } from 'recharts';
import { monthLabel, whole, formatDate, money } from '../../../lib/format.ts';
import { scale } from '../scale.ts';
import { pointing } from '../pointing.tsx';
import { Details } from '../Details/Details.tsx';

export function BalanceChart({ forecast }: { forecast: Forecast }) {
  const ticks = useLabelledDays(forecast);
  const balances = forecast.days.map((day) => day.balance);
  const [top, bottom] = [Math.max(...balances), Math.min(...balances)];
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
