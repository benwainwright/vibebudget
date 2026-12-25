import type { useForecastReport } from '../useForecastReport.ts';

type LedgerHeadProperties = Readonly<Pick<ReturnType<typeof useForecastReport>, 'isNarrow'>>;

export function LedgerHead({ isNarrow }: LedgerHeadProperties) {
  return (
    <thead>
      <tr>
        <th>Date</th>
        <th>Payment</th>
        <th className="num">Amount</th>
        {!isNarrow && <th className="num">Age of money</th>}
        <th className="num">On hand</th>
        {!isNarrow && <th className="num">Set aside</th>}
      </tr>
    </thead>
  );
}
