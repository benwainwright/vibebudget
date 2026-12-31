import { Area, AreaChart, CartesianGrid, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { Chart } from '#src/components/domain/charts/Chart/Chart.tsx';
import {
  AT_TOP,
  CROSSHAIR,
  GRID,
  MARGIN,
  ON_HAND,
  POINTED_AT,
  POUND,
  SOLID_LINE,
  X_AXIS,
  Y_AXIS,
  ZERO_LINE,
} from '#src/components/domain/charts/Chart/chart-style.ts';
import { createPointing } from '#src/components/domain/charts/Chart/pointing.tsx';
import { scale } from '#src/components/domain/charts/Chart/scale.ts';
import { useLabelled } from '#src/components/domain/charts/Chart/useLabelled.ts';
import type { WorthMonth } from '#src/components/features/reports/TrendsReport/trends.ts';
import { formatShortMonth, formatWhole } from '#src/lib/format.ts';
import { WorthDetails } from './WorthDetails.tsx';

const WORTH_AREA = { ...SOLID_LINE, stroke: ON_HAND, fill: ON_HAND, fillOpacity: 0.08, activeDot: { ...POINTED_AT, fill: ON_HAND } };

interface WorthChartProperties {
  readonly worth: readonly WorthMonth[];
}

export function WorthChart({ worth }: WorthChartProperties) {
  const ticks = useLabelled(worth.map(({ month }) => month));
  const amounts = worth.map((at) => at.worth);
  return (
    <Chart title="Net worth" note="Every account added up, at the end of each month">
      <AreaChart data={[...worth]} margin={MARGIN}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="month" ticks={ticks} tickFormatter={formatShortMonth} {...X_AXIS} />
        <YAxis {...scale(amounts, POUND)} tickFormatter={(amount: number) => formatWhole(amount)} {...Y_AXIS} />
        {amounts.some((amount) => amount < 0) && <ReferenceLine {...ZERO_LINE} />}
        <Tooltip
          cursor={CROSSHAIR}
          position={AT_TOP}
          content={createPointing(worth, (at) => (
            <WorthDetails at={at} />
          ))}
        />
        <Area dataKey="worth" {...WORTH_AREA} />
      </AreaChart>
    </Chart>
  );
}
