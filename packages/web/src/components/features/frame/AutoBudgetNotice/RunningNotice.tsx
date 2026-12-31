import { LoadingOutlined } from '@ant-design/icons';
import { Notice } from '#src/components/core/Notice.tsx';
import { describeTriggerText } from '#src/auto-budget/run-text.ts';
import type { AutoBudgetRunRecord } from '#src/auto-budget/useAutoBudgetRuns.ts';

type RunningNoticeProperties = Readonly<Pick<AutoBudgetRunRecord, 'trigger'>>;

export function RunningNotice({ trigger }: RunningNoticeProperties) {
  return (
    <Notice
      kind="news"
      type="info"
      showIcon
      icon={<LoadingOutlined aria-hidden />}
      title="Auto budget is running"
      description={`${describeTriggerText(trigger)}. The budget will update when it’s done.`}
    />
  );
}
