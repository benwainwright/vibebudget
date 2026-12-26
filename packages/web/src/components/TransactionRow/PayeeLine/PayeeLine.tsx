import { valueFor } from '@budget/core';
import type { ReactNode } from 'react';
import { Muted } from '#src/components/Muted.tsx';
import tableStyles from '#src/components/TransactionTable/TransactionTable.module.css';
import styles from './PayeeLine.module.css';

interface Detail {
  readonly kind: 'came-as' | 'memo' | 'note';
  readonly text: string;
}

interface PayeeLineProperties {
  readonly name: ReactNode;
  readonly tags: ReactNode;
  readonly details: readonly Detail[];
}

export function PayeeLine({ name, tags, details }: PayeeLineProperties) {
  const told = details.filter(({ text }) => text !== '');
  return (
    <td className={tableStyles['cPayee']}>
      <div className={styles['line']}>
        <span className={styles['name']}>{name}</span>
        <span className={styles['tags']}>{tags}</span>
        {told.length > 0 && (
          <span className={styles['details']} title={told.map(({ text }) => text).join('\n')}>
            <Muted small>
              {told.map(({ kind, text }) => (
                <span key={kind} className={valueFor(styles, kind)} data-testid={kind}>
                  {text}
                </span>
              ))}
            </Muted>
          </span>
        )}
      </div>
    </td>
  );
}
