import type { Forecast } from '@budget/core';
import { formatDate, formatMoneyAmount } from '#src/lib/format.ts';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { SetAside } from './SetAside.tsx';

interface SetAsideRowProperties {
  readonly data: Forecast;
  readonly isNarrow: boolean;
}

export function SetAsideRow({ data, isNarrow }: SetAsideRowProperties) {
  return (
    data.setAside > 0 && (
      <tr data-testid="ledger-set-aside">
        <td style={{ whiteSpace: 'nowrap' }}>{formatDate(data.from)}</td>
        <th scope="row">Already set aside for longer targets</th>
        <td className="num">
          <Amount value={-data.setAside} />
        </td>
        {!isNarrow && <td />}
        <td className="num">
          <Amount value={data.opening - data.setAside} />
          {isNarrow && <SetAside amount={data.setAside} />}
        </td>
        {!isNarrow && <td className="num">{formatMoneyAmount(data.setAside)}</td>}
      </tr>
    )
  );
}
