import { listFigures } from '#src/auto-budget/run-text.ts';
import type { Outcome } from '#src/auto-budget/types.ts';
import { formatMoneyAmount } from '#src/lib/format.ts';
import styles from './RunDetails.module.css';

interface RunFiguresProperties {
  readonly outcome: Outcome;
}

export function RunFigures({ outcome }: RunFiguresProperties) {
  return (
    <dl className={styles['figures']}>
      {listFigures(outcome).map(({ label, amount }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{formatMoneyAmount(amount)}</dd>
        </div>
      ))}
    </dl>
  );
}
