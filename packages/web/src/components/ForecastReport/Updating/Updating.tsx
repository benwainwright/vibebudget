import type { ReactNode } from 'react';
import { WorkingOut } from '#src/components/ForecastReport/WorkingOut.tsx';
import styles from './Updating.module.css';

interface UpdatingProperties {
  readonly isUpdating: boolean;
  readonly children: ReactNode;
}

export function Updating({ isUpdating, children }: UpdatingProperties) {
  return (
    <div aria-busy={isUpdating}>
      {isUpdating && (
        <div className={styles['notice']}>
          <div className={styles['label']}>
            <WorkingOut />
          </div>
        </div>
      )}
      <div className={isUpdating ? styles['outdated'] : undefined}>{children}</div>
    </div>
  );
}
