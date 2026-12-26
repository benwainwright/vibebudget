import styles from './AutoBudgetNotice.module.css';
import { RanNotice } from './RanNotice.tsx';
import { RunningNotice } from './RunningNotice.tsx';
import { useAutoBudgetNotice } from './useAutoBudgetNotice.ts';

export function AutoBudgetNotice() {
  const { running, newest, unseen, openRun, markSeen } = useAutoBudgetNotice();
  if (running) {
    return (
      <div className={styles['notice']}>
        <RunningNotice trigger={running.trigger} />
      </div>
    );
  }
  return (
    newest && (
      <div className={styles['notice']}>
        <RanNotice newest={newest} unseen={unseen} onOpen={openRun} onDismiss={markSeen} />
      </div>
    )
  );
}
