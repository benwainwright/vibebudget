import { DashCell } from './DashCell.tsx';
import type { Forecast } from '@budget/core';
import { formatDate } from '#src/lib/format.ts';
import { Amount } from '#src/components/domain/money/Amount.tsx';

interface OpeningRowProperties {
  readonly data: Forecast;
  readonly isNarrow: boolean;
}

export function OpeningRow({ data, isNarrow }: OpeningRowProperties) {
  return (
    <tr data-testid="ledger-opening">
      <td style={{ whiteSpace: 'nowrap' }}>{formatDate(data.from)}</td>
      <th scope="row">In your accounts</th>
      <td className="num" />
      {!isNarrow && <td />}
      <td className="num">
        <Amount value={data.opening} />
      </td>
      {!isNarrow && <DashCell amount={0} />}
    </tr>
  );
}
