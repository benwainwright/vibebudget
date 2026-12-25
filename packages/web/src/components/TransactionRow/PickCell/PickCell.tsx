import { Checkbox } from 'antd';
import type { TransactionRowProperties } from '../TransactionRow.tsx';

interface PickCellProperties extends Pick<TransactionRowProperties, 'transaction' | 'context'> {
  readonly isPicked: boolean;
}

export function PickCell({ transaction, context, isPicked }: PickCellProperties) {
  return (
    <td className="c-pick">
      <Checkbox
        aria-label={`Choose ${transaction.payee}`}
        checked={isPicked}
        onChange={(event) => {
          context.onPick(transaction.id, event.target.checked);
        }}
      />
    </td>
  );
}
