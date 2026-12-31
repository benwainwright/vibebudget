import { hasText } from '@budget/core';
import { SpokenHead } from '#src/components/core/SpokenHead/SpokenHead.tsx';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { Subtitle } from '#src/components/core/Subtitle.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';
import styles from './AmountsTable.module.css';

export interface AmountRow {
  readonly name: string;
  readonly amount: number;
  readonly detail?: string | undefined;
  readonly warning?: string | undefined;
}

interface AmountsTableProperties {
  readonly title: string;
  readonly columns: readonly string[];
  readonly rows: readonly AmountRow[];
  readonly total?: number;
}

export function AmountsTable({ title, columns, rows, total }: AmountsTableProperties) {
  return (
    <section className={styles['amounts']} aria-label={title}>
      <div className={styles['title']}>
        <Subtitle>{title}</Subtitle>
        {total !== undefined && (
          <span>
            {formatMoneyAmount(total)}
            <SpokenOnly> in all</SpokenOnly>
          </span>
        )}
      </div>
      <table className={styles['table']} aria-label={title}>
        <SpokenHead columns={columns} />
        <tbody>
          {rows.map(({ name, amount, detail, warning }, index) => (
            <tr key={index}>
              <th scope="row">{name}</th>
              {hasText(detail) && <td className={styles['detail']}>{detail}</td>}
              <td className={styles['amount']}>
                {formatMoneyAmount(amount)}
                {hasText(warning) && <div className={styles['warning']}>{warning}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
