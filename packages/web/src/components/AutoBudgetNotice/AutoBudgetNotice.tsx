import { useAutoBudgetRuns } from '../../auto-budget/useAutoBudgetRuns.ts';
import { useMarkAutoBudgetSeen } from '../../auto-budget/useMarkAutoBudgetSeen.ts';
import { useLocation, useNavigate } from 'react-router';
import { Alert, Button } from 'antd';
import { LoadingOutlined } from '@ant-design/icons';
import { triggerText, headline, formatRunTime } from '../../auto-budget/run-text.ts';

export function AutoBudgetNotice() {
  const { data } = useAutoBudgetRuns();
  const seen = useMarkAutoBudgetSeen();
  const location = useLocation();
  const navigate = useNavigate();
  if (!data || location.pathname === '/history') return null;

  const running = data.runs.find((run) => run.status === 'running');
  if (running) {
    return (
      <Alert
        type="info"
        showIcon
        icon={<LoadingOutlined aria-hidden />}
        style={{ marginBottom: 16 }}
        title="Auto budget is running"
        description={`${triggerText(running.trigger)}. The budget will update when it’s done.`}
      />
    );
  }

  if (data.unseen === 0) return null;
  const newest = data.runs.find((run) => run.trigger.kind !== 'manual');
  if (!newest) return null;
  const isFailed = newest.status === 'failed';
  return (
    <Alert
      type={isFailed ? 'warning' : 'success'}
      showIcon
      style={{ marginBottom: 16 }}
      title={data.unseen === 1 ? headline(newest) : `Auto budget ran ${String(data.unseen)} times since you last looked`}
      description={`${data.unseen === 1 ? '' : 'Last: '}${triggerText(newest.trigger)}, ${formatRunTime(newest.startedAt)}.`}
      action={
        <Button size="small" onClick={() => navigate(`/history?show=auto&run=${newest.id}`)}>
          See what it did
        </Button>
      }
      closable={{
        'aria-label': 'Dismiss',
        onClose: () => {
          seen.mutate(newest.startedAt);
        },
      }}
    />
  );
}
