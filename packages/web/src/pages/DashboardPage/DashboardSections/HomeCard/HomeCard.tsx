import { clsx } from 'clsx';
import type { DashboardSection } from '@budget/core';
import type { ReactNode } from 'react';
import styles from './HomeCard.module.css';
import { useHomeCard } from './useHomeCard.ts';

export interface HomeCardProperties {
  readonly id: DashboardSection;
  readonly children: ReactNode;
}

export function HomeCard({ id, children }: HomeCardProperties) {
  const { card, height } = useHomeCard(id);
  return (
    <div
      ref={card}
      className={clsx(styles['homeCard'], height > 0 && styles['waiting'])}
      style={height > 0 ? { height } : undefined}
      data-section={id}
    >
      {children}
    </div>
  );
}
