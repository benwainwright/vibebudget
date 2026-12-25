import { LoadingOutlined } from '@ant-design/icons';
import { Alert, Button } from 'antd';
import { useLocation, useNavigate } from 'react-router';
import { formatRunTime, headline, triggerText } from '../autoBudgetText.ts';
import { useAutoBudgetRuns, useMarkAutoBudgetSeen } from '../queries.ts';

/**
 * Above every page: says when auto budget is running, or has run since you
 * last looked because of a sync, with a link to what it did and why.
 */
export function AutoBudgetNotice() {
  const { data } = useAutoBudgetRuns();
  const seen = useMarkAutoBudgetSeen();
  const location = useLocation();
  const navigate = useNavigate();
  // The history says all this itself.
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
  const failed = newest.status === 'failed';
  return (
    <Alert
      type={failed ? 'warning' : 'success'}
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
