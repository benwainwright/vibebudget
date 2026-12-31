import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { Chart } from '#src/components/domain/charts/Chart/Chart.tsx';
import { GRID, MARGIN, ON_HAND, POUND, SET_ASIDE, X_AXIS, Y_AXIS } from '#src/components/domain/charts/Chart/chart-style.ts';
import { createPointing } from '#src/components/domain/charts/Chart/pointing.tsx';
import { scale } from '#src/components/domain/charts/Chart/scale.ts';
import { useLabelled } from '#src/components/domain/charts/Chart/useLabelled.ts';
import type { FlowMonth } from '#src/components/features/reports/TrendsReport/trends.ts';
import { formatShortMonth, formatWhole } from '#src/lib/format.ts';
import { FlowDetails } from './FlowDetails.tsx';
import { FlowKeys } from './FlowKeys.tsx';

const CORNER = 3;
const ROUNDED_TOP: [number, number, number, number] = [CORNER, CORNER, 0, 0];
const BAR = { maxBarSize: 24, radius: ROUNDED_TOP, isAnimationActive: false };

interface FlowChartProperties {
  readonly flows: readonly FlowMonth[];
}

export function FlowChart({ flows }: FlowChartProperties) {
  const ticks = useLabelled(flows.map(({ month }) => month));
  const upright = scale(
    flows.flatMap(({ income, spending }) => [income, spending]),
    POUND,
  );
  return (
    <Chart title="Money in and out" note="Income and spending each month" legend={<FlowKeys />}>
      <BarChart data={[...flows]} margin={MARGIN} barGap={2}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="month" ticks={ticks} tickFormatter={formatShortMonth} {...X_AXIS} />
        <YAxis {...upright} tickFormatter={(amount: number) => formatWhole(amount)} {...Y_AXIS} />
        <Tooltip
          cursor={{ fill: 'rgba(0,0,0,0.04)' }}
          content={createPointing(flows, (flow) => (
            <FlowDetails flow={flow} />
          ))}
        />
        <Bar dataKey="income" fill={ON_HAND} {...BAR} />
        <Bar dataKey="spending" fill={SET_ASIDE} {...BAR} />
      </BarChart>
    </Chart>
  );
}
