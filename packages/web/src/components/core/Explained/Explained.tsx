import type { ReactNode } from 'react';
import { ButtonWithPopover } from '#src/components/core/ButtonWithPopover/ButtonWithPopover.tsx';
import styles from './Explained.module.css';

interface ExplainedProperties {
  readonly label: string;
  readonly text: ReactNode;
  readonly children: ReactNode;
}

export function Explained({ label, text, children }: ExplainedProperties) {
  return (
    <ButtonWithPopover opens={{ label, content: <p className={styles['text']}>{text}</p> }}>
      {children}
    </ButtonWithPopover>
  );
}
