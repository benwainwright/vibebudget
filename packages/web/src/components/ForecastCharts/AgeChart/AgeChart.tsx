import { DayDetails } from './DayDetails/DayDetails.tsx';
import { AgeKeys } from './AgeKeys/AgeKeys.tsx';
import { type ForecastEvent, type Forecast, type IsoDate, addDays } from '@budget/core';
import { useLabelledDays } from '../useLabelled.ts';
import { Chart } from '../Chart/Chart.tsx';

import { AGE, MARGIN, GRID, X_AXIS, Y_AXIS, CROSSHAIR } from '../chart-style.ts';
import { LineChart, CartesianGrid, XAxis, YAxis, Tooltip, Line } from 'recharts';
import { monthLabel, days } from '../../../lib/format.ts';
import { scale } from '../scale.ts';
import { pointing } from '../pointing.tsx';

export type Paid = ForecastEvent & { age: number };

const averageAge = (paid: readonly Paid[]) =>
  paid.reduce((sum, event) => sum + event.age * event.amount, 0) / paid.reduce((sum, event) => sum + event.amount, 0);

export const AVERAGED_DAYS = 30;

interface AgeChartProperties {
  readonly forecast: Forecast;
}

export function AgeChart({ forecast }: AgeChartProperties) {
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
    <Chart title="Age of money" note="Days between money being budgeted and spent" legend={<AgeKeys />}>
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
            <DayDetails date={date} age={age} paid={paid} average={average} />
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
