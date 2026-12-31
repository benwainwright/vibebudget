import type { Forecast, Month } from '@budget/core';
import { Bar, CartesianGrid, ComposedChart, LabelList, Line, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { describeMonthLabel, formatWhole } from '#src/lib/format.ts';
import {
  GRID,
  MARGIN,
  formatPounds,
  SOLID_LINE,
  TREND,
  X_AXIS,
  Y_AXIS,
  ZERO_LINE,
} from '#src/components/features/forecast/ForecastCharts/chart-style.ts';
import { Chart } from '#src/components/features/forecast/ForecastCharts/Chart.tsx';
import { createPointing } from '#src/components/features/forecast/ForecastCharts/pointing.tsx';
import { LowestKeys } from './LowestKeys.tsx';
import { MonthDetails } from './MonthDetails.tsx';
import { useLowestChart } from './useLowestChart.ts';

const LABELS = {
  position: 'top',
  formatter: (value: unknown) => formatPounds(Number(value)),
  fontSize: '0.75rem',
  fill: 'rgba(0,0,0,0.75)',
  stroke: '#fff',
  strokeWidth: 4,
  strokeLinejoin: 'round',
  paintOrder: 'stroke',
} as const;

const CORNER = 4;
const ROUNDED_TOP: [number, number, number, number] = [CORNER, CORNER, 0, 0];

const TREND_LINE = { ...SOLID_LINE, stroke: TREND, strokeDasharray: '6 4', activeDot: false };

const getLabelOf = (month: Month) => describeMonthLabel(`${month}-01`);

interface LowestChartProperties {
  readonly forecast: Forecast;
}

export function LowestChart({ forecast }: LowestChartProperties) {
  const { trend } = forecast;
  const { months, ticks, upright, isEverBelow, isLabelled } = useLowestChart(forecast);
  if (months.length === 0) {
    return null;
  }
  const legend = trend && <LowestKeys trend={trend} />;
  return (
    <Chart title="Lowest on hand each month" note="The least there’d be at the end of any day" legend={legend}>
      <ComposedChart data={months} margin={MARGIN}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="month" ticks={ticks} tickFormatter={getLabelOf} {...X_AXIS} />
        <YAxis {...upright} tickFormatter={(amount: number) => formatWhole(amount)} {...Y_AXIS} />
        {isEverBelow && <ReferenceLine {...ZERO_LINE} />}
        <Tooltip
          cursor={{ fill: 'rgba(0,0,0,0.04)' }}
          content={createPointing(months, (month) => (
            <MonthDetails month={month} />
          ))}
        />
        <Bar dataKey="balance" maxBarSize={40} radius={ROUNDED_TOP} isAnimationActive={false}>
          {isLabelled && <LabelList dataKey="balance" {...LABELS} />}
        </Bar>
        <Line dataKey="trend" {...TREND_LINE} />
      </ComposedChart>
    </Chart>
  );
}
