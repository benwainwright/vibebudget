import { useAutoBudgetRuns } from '../../auto-budget/useAutoBudgetRuns.ts';
import { useMarkAutoBudgetSeen } from '../../auto-budget/useMarkAutoBudgetSeen.ts';
import { useEffect } from 'react';

export function useSeen(isListed: boolean) {
  const { data } = useAutoBudgetRuns();
  const { mutate: markSeen } = useMarkAutoBudgetSeen();
  const latest = data?.runs.find((run) => run.status !== 'running')?.startedAt;
  const unseen = data?.unseen ?? 0;
  useEffect(() => {
    if (isListed && latest && unseen > 0) {
      markSeen(latest);
    }
  }, [isListed, latest, unseen, markSeen]);
}
