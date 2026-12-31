import { ON_HAND } from '#src/components/domain/charts/Chart/chart-style.ts';
import { Details } from '#src/components/domain/charts/Chart/Details.tsx';
import type { WorthMonth } from '#src/components/features/reports/TrendsReport/trends.ts';
import { formatMoneyAmount, formatShortMonth } from '#src/lib/format.ts';

interface WorthDetailsProperties {
  readonly at: WorthMonth;
}

export function WorthDetails({ at }: WorthDetailsProperties) {
  return (
    <Details
      title={formatShortMonth(at.month)}
      rows={[
        { name: 'Net worth', colour: ON_HAND, value: formatMoneyAmount(at.worth) },
        ...(at.change === null ? [] : [{ name: 'Change', value: formatMoneyAmount(at.change) }]),
      ]}
    />
  );
}
