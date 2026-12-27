import type { ReactNode } from 'react';
import { Outdated } from '#src/components/core/Outdated/Outdated.tsx';
import { WorkingOut } from '#src/components/features/forecast/ForecastReport/WorkingOut.tsx';
import styles from './Updating.module.css';

interface UpdatingProperties {
  readonly isUpdating: boolean;
  readonly children: ReactNode;
}

export function Updating({ isUpdating, children }: UpdatingProperties) {
  return (
    <div>
      {isUpdating && (
        <div className={styles['notice']}>
          <div className={styles['label']}>
            <WorkingOut />
          </div>
        </div>
      )}
      <Outdated isOutdated={isUpdating}>{children}</Outdated>
    </div>
  );
}
