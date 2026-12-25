import { LoadingOutlined } from '@ant-design/icons';
import { Alert } from 'antd';
import { triggerText } from '../../auto-budget/run-text.ts';
import type { AutoBudgetRunRecord } from '../../auto-budget/useAutoBudgetRuns.ts';

type RunningNoticeProperties = Readonly<Pick<AutoBudgetRunRecord, 'trigger'>>;

export function RunningNotice({ trigger }: RunningNoticeProperties) {
  return (
    <Alert
      type="info"
      showIcon
      icon={<LoadingOutlined aria-hidden />}
      style={{ marginBottom: 16 }}
      title="Auto budget is running"
      description={`${triggerText(trigger)}. The budget will update when it’s done.`}
    />
  );
}
