import type { Forecast } from '@budget/core';
import { dayMonth, money } from '../../../lib/format.ts';
import { Amount } from '../../Amount/Amount.tsx';
import { SetAside } from '../SetAside/SetAside.tsx';

interface SetAsideRowProperties {
  readonly data: Forecast;
  readonly isNarrow: boolean;
}

export function SetAsideRow({ data, isNarrow }: SetAsideRowProperties) {
  return (
    data.setAside > 0 && (
      <tr data-testid="ledger-set-aside">
        <td style={{ whiteSpace: 'nowrap' }}>{dayMonth(data.from)}</td>
        <td>Already set aside for longer targets</td>
        <td className="num">
          <Amount value={-data.setAside} />
        </td>
        {!isNarrow && <td />}
        <td className="num">
          <Amount value={data.opening - data.setAside} />
          {isNarrow && <SetAside amount={data.setAside} />}
        </td>
        {!isNarrow && <td className="num">{money(data.setAside)}</td>}
      </tr>
    )
  );
}
