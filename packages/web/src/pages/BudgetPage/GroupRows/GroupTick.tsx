import { clsx } from 'clsx';
import styles from '#src/pages/BudgetPage/BudgetTable/BudgetTable.module.css';
import { Checkbox } from 'antd';

interface GroupTickProperties {
  readonly name: string;
  readonly ids: readonly string[];
  readonly count: number;
  readonly onTick: (ids: readonly string[], isOn: boolean) => void;
}

export function GroupTick({ name, ids, count, onTick }: GroupTickProperties) {
  return (
    <Checkbox
      className={clsx(styles['categoryTick'])}
      aria-label={`Select all of ${name}`}
      disabled={ids.length === 0}
      checked={count > 0 && count === ids.length}
      indeterminate={count > 0 && count < ids.length}
      onChange={(event) => {
        onTick(ids, event.target.checked);
      }}
    />
  );
}
