import { useLocation, useNavigate } from 'react-router';
import { useAutoBudgetRuns } from '#src/auto-budget/useAutoBudgetRuns.ts';
import { useMarkAutoBudgetSeen } from '#src/auto-budget/useMarkAutoBudgetSeen.ts';

const NO_RUNS = { runs: [], unseen: 0 };

export function useAutoBudgetNotice() {
  const { data, refetch } = useAutoBudgetRuns();
  const seen = useMarkAutoBudgetSeen();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { runs, unseen } = data && pathname !== '/history' ? data : NO_RUNS;
  return {
    running: runs.find((run) => run.status === 'running'),
    newest: unseen > 0 ? runs.find((run) => run.trigger.kind !== 'manual') : undefined,
    unseen,
    openRun: (id: string) => {
      void navigate(`/history?show=auto&run=${id}`);
    },
    markSeen: (startedAt: string) => {
      seen.mutate(startedAt, { onError: () => void refetch() });
    },
  };
}
