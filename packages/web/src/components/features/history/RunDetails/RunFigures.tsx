import { figures } from '#src/auto-budget/run-text.ts';
import type { Outcome } from '#src/auto-budget/types.ts';
import { money } from '#src/lib/format.ts';
import styles from './RunDetails.module.css';

interface RunFiguresProperties {
  readonly outcome: Outcome;
}

export function RunFigures({ outcome }: RunFiguresProperties) {
  return (
    <dl className={styles['figures']}>
      {figures(outcome).map(({ label, amount }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{money(amount)}</dd>
        </div>
      ))}
    </dl>
  );
}
