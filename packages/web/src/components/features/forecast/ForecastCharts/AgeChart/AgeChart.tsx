import { utcDateOf, type Forecast } from '@budget/core';
import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';
import { days, monthLabel } from '#src/lib/format.ts';
import {
  AGE,
  AT_TOP,
  CROSSHAIR,
  GRID,
  MARGIN,
  POINTED_AT,
  SMALL_DOT,
  SOLID_LINE,
  X_AXIS,
  Y_AXIS,
} from '#src/components/features/forecast/ForecastCharts/chart-style.ts';
import { Chart } from '#src/components/features/forecast/ForecastCharts/Chart.tsx';
import { pointing } from '#src/components/features/forecast/ForecastCharts/pointing.tsx';
import { scale } from '#src/components/features/forecast/ForecastCharts/scale.ts';
import { AgeKeys } from './AgeKeys.tsx';
import { DayDetails } from './DayDetails.tsx';
import { useAgeChart } from './useAgeChart.ts';

const DAY_DOTS = {
  stroke: 'none',
  dot: { ...SMALL_DOT, fill: AGE },
  activeDot: { ...POINTED_AT, fill: AGE },
  isAnimationActive: false,
};

const dateLabel = (time: number) => monthLabel(utcDateOf(new Date(time)));

interface AgeChartProperties {
  readonly forecast: Forecast;
}

export function AgeChart({ forecast }: AgeChartProperties) {
  const { ticks, ages, domain } = useAgeChart(forecast);
  if (ages.length === 0) {
    return null;
  }
  const upright = scale(
    ages.map((day) => day.age),
    1,
  );
  return (
    <Chart
      title="Age of money"
      note="Days between money being budgeted and spent"
      legend={<AgeKeys />}
    >
      <LineChart data={ages} margin={MARGIN}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis
          dataKey="time"
          type="number"
          domain={domain}
          ticks={ticks}
          tickFormatter={dateLabel}
          {...X_AXIS}
        />
        <YAxis {...upright} tickFormatter={days} {...Y_AXIS} />
        <Tooltip
          cursor={CROSSHAIR}
          position={AT_TOP}
          content={pointing(ages, (day) => (
            <DayDetails day={day} />
          ))}
        />
        <Line dataKey="age" {...DAY_DOTS} />
        <Line dataKey="average" type="monotone" stroke={AGE} activeDot={false} {...SOLID_LINE} />
      </LineChart>
    </Chart>
  );
}
