import { ON_HAND, SET_ASIDE } from '#src/components/domain/charts/Chart/chart-style.ts';
import { Details } from '#src/components/domain/charts/Chart/Details.tsx';
import type { FlowMonth } from '#src/components/features/reports/TrendsReport/trends.ts';
import { formatMoneyAmount, formatShortMonth } from '#src/lib/format.ts';

interface FlowDetailsProperties {
  readonly flow: FlowMonth;
}

export function FlowDetails({ flow }: FlowDetailsProperties) {
  return (
    <Details
      title={formatShortMonth(flow.month)}
      rows={[
        { name: 'In', colour: ON_HAND, value: formatMoneyAmount(flow.income) },
        { name: 'Out', colour: SET_ASIDE, value: formatMoneyAmount(flow.spending) },
        { name: 'Left over', value: formatMoneyAmount(flow.left) },
      ]}
    />
  );
}
