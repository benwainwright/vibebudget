import { CutShort } from '#src/components/core/CutShort.tsx';
import { valueFor } from '@budget/core';
import type { ReactNode } from 'react';
import { Muted } from '#src/components/core/Muted.tsx';
import styles from './PayeeLine.module.css';

interface Detail {
  readonly kind: 'came-as' | 'memo' | 'note';
  readonly text: string;
}

interface PayeeLineProperties {
  readonly name: ReactNode;
  readonly tags: ReactNode;
  readonly details: readonly Detail[];
  readonly action?: ReactNode;
}

export function PayeeLine({ name, tags, details, action }: PayeeLineProperties) {
  const told = details.filter(({ text }) => text !== '');
  return (
    <div className={styles['line']}>
      <span className={styles['name']}>{name}</span>
      <span className={styles['tags']}>{tags}</span>
      {told.length > 0 && (
        <CutShort className={styles['details']} text={told.map(({ text }) => text).join('\n')}>
          <Muted small>
            {told.map(({ kind, text }) => (
              <span key={kind} className={valueFor(styles, kind)} data-testid={kind}>
                {text}
              </span>
            ))}
          </Muted>
        </CutShort>
      )}
      {action}
    </div>
  );
}
