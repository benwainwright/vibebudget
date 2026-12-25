import { DayDetails } from './DayDetails/DayDetails.tsx';
import { BalanceKeys } from './BalanceKeys/BalanceKeys.tsx';
import type { Forecast } from '@budget/core';

import { ON_HAND, BELOW_ZERO, SET_ASIDE, MARGIN, GRID, X_AXIS, POUND, Y_AXIS, CROSSHAIR } from '../chart-style.ts';
import { Chart } from '../Chart/Chart.tsx';

import { ComposedChart, CartesianGrid, XAxis, YAxis, ReferenceLine, Tooltip, Area, Line } from 'recharts';
import { monthLabel, whole } from '../../../lib/format.ts';
import { scale } from '../scale.ts';
import { pointing } from '../pointing.tsx';

import { useBalanceChart } from './useBalanceChart.ts';

export interface BalanceChartProperties {
  readonly forecast: Forecast;
}

export function BalanceChart({ forecast }: BalanceChartProperties) {
  const { ticks, balances, top, bottom, zero } = useBalanceChart({ forecast });
  const stops = (above: number, below: number) => [
    <stop key="above" offset={zero} stopColor={ON_HAND} stopOpacity={above} />,
    <stop key="below" offset={zero} stopColor={BELOW_ZERO} stopOpacity={below} />,
  ];
  return (
    <Chart title="Money on hand and set aside" note="At the end of each day" legend={<BalanceKeys />}>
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
            <DayDetails day={day} />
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
