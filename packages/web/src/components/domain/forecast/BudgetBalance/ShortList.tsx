import { type FundingGap, required } from '@budget/core';
import styles from './BudgetBalance.module.css';
import { ShortItem } from './ShortItem.tsx';

interface ShortListProperties {
  readonly short: FundingGap[][];
}

export function ShortList({ short }: ShortListProperties) {
  return (
    <ul className={styles['shortList']} aria-label="Not fully funded">
      {short.map((gaps) => {
        const { kind, name, short: missing, date } = required(gaps[0]);
        return (
          <ShortItem
            key={`${kind} ${name}`}
            kind={kind}
            name={name}
            missing={missing}
            date={date}
            gaps={gaps}
          />
        );
      })}
    </ul>
  );
}
