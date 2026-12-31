import type { FlowMonth, WorthMonth } from '#src/components/features/reports/TrendsReport/trends.ts';
import { FlowChart } from './FlowChart.tsx';
import { WorthChart } from './WorthChart.tsx';

interface TrendChartsProperties {
  readonly flows: readonly FlowMonth[];
  readonly worth: readonly WorthMonth[];
}

export default function TrendCharts({ flows, worth }: TrendChartsProperties) {
  return (
    <>
      <FlowChart flows={flows} />
      <WorthChart worth={worth} />
    </>
  );
}
