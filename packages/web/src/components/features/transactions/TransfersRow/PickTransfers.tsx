import styles from '#src/components/domain/transactions/TransactionTable/TransactionTable.module.css';
import { Checkbox } from 'antd';
import { formatDate } from '#src/lib/format.ts';
import type { TransfersRowProperties } from './TransfersRow.tsx';

interface PickTransfersProperties extends Pick<TransfersRowProperties, 'date'> {
  readonly label: string;
  readonly isAllChosen: boolean;
  readonly chosen: number;
  readonly choose: (isOn: boolean) => void;
}

export function PickTransfers({
  date,
  label,
  isAllChosen,
  chosen,
  choose,
}: PickTransfersProperties) {
  return (
    <td className={styles['cPick']}>
      <Checkbox
        aria-label={`Choose ${label} on ${formatDate(date)}`}
        checked={isAllChosen}
        indeterminate={chosen > 0 && !isAllChosen}
        onChange={(event) => {
          choose(event.target.checked);
        }}
      />
    </td>
  );
}
