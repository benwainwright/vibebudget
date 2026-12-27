import { Notice } from '#src/components/core/Notice.tsx';
import styles from './NotLoadedNotice.module.css';
import { useIsPartMissing } from './useIsPartMissing.ts';

export function NotLoadedNotice() {
  const isMissing = useIsPartMissing();
  return (
    isMissing && (
      <div className={styles['notice']}>
        <Notice
          kind="news"
          type="info"
          showIcon
          title="Part of this hadn’t loaded before you went offline. It’ll appear once you’re back online."
        />
      </div>
    )
  );
}
