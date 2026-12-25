import { RanNotice } from './RanNotice.tsx';
import { RunningNotice } from './RunningNotice.tsx';
import { useAutoBudgetNotice } from './useAutoBudgetNotice.ts';

export function AutoBudgetNotice() {
  const { running, newest, unseen, openRun, markSeen } = useAutoBudgetNotice();
  if (running) {
    return <RunningNotice trigger={running.trigger} />;
  }
  return newest ? <RanNotice newest={newest} unseen={unseen} onOpen={openRun} onDismiss={markSeen} /> : null;
}
