import type { Forecast } from '@budget/core';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { monthLabel, whole } from '#src/lib/format.ts';
import {
  AT_TOP,
  BELOW_ZERO,
  CROSSHAIR,
  GRID,
  MARGIN,
  ON_HAND,
  POINTED_AT,
  SET_ASIDE,
  SOLID_LINE,
  X_AXIS,
  Y_AXIS,
  ZERO_LINE,
} from '#src/components/features/forecast/ForecastCharts/chart-style.ts';
import { Chart } from '#src/components/features/forecast/ForecastCharts/Chart.tsx';
import { pointing } from '#src/components/features/forecast/ForecastCharts/pointing.tsx';
import { BalanceKeys } from './BalanceKeys.tsx';
import { DayDetails } from './DayDetails.tsx';
import { GRADIENT_ID, useBalanceChart } from './useBalanceChart.ts';

const BALANCE_AREA = {
  ...SOLID_LINE,
  type: 'stepAfter',
  fillOpacity: 0.08,
  activeDot: { ...POINTED_AT, fill: ON_HAND },
} as const;
const SET_ASIDE_LINE = {
  ...SOLID_LINE,
  type: 'stepAfter',
  stroke: SET_ASIDE,
  activeDot: POINTED_AT,
} as const;

interface BalanceChartProperties {
  readonly forecast: Forecast;
}

export function BalanceChart({ forecast }: BalanceChartProperties) {
  const { ticks, upright, isEverBelow, zero, colour } = useBalanceChart(forecast);
  return (
    <Chart
      title="Money on hand and set aside"
      note="At the end of each day"
      legend={<BalanceKeys />}
    >
      <ComposedChart data={forecast.days} margin={MARGIN}>
        <defs>
          <linearGradient id={GRADIENT_ID} x1="0" y1="0" x2="0" y2="1">
            <stop offset={zero} stopColor={ON_HAND} />
            <stop offset={zero} stopColor={BELOW_ZERO} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="date" ticks={ticks} tickFormatter={monthLabel} {...X_AXIS} />
        <YAxis {...upright} tickFormatter={(amount: number) => whole(amount)} {...Y_AXIS} />
        {isEverBelow && <ReferenceLine {...ZERO_LINE} />}
        <Tooltip
          cursor={CROSSHAIR}
          position={AT_TOP}
          content={pointing(forecast.days, (day) => (
            <DayDetails day={day} />
          ))}
        />
        <Area dataKey="balance" stroke={colour} fill={colour} {...BALANCE_AREA} />
        <Line dataKey="setAside" {...SET_ASIDE_LINE} />
      </ComposedChart>
    </Chart>
  );
}
