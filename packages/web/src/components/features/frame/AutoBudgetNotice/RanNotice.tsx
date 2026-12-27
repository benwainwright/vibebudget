import { Button, Flex } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import { headline, triggerText } from '#src/auto-budget/run-text.ts';
import { formatDayAndTime } from '#src/lib/format.ts';
import type { AutoBudgetRunRecord } from '#src/auto-budget/useAutoBudgetRuns.ts';

interface RanNoticeProperties {
  readonly newest: AutoBudgetRunRecord;
  readonly unseen: number;
  readonly onOpen: (id: string) => void;
  readonly onDismiss: (startedAt: string) => void;
}

export function RanNotice({ newest, unseen, onOpen, onDismiss }: RanNoticeProperties) {
  const isOnlyOne = unseen === 1;
  const open = () => {
    onOpen(newest.id);
  };
  const dismiss = () => {
    onDismiss(newest.startedAt);
  };
  return (
    <Notice
      kind="news"
      type={newest.status === 'failed' ? 'warning' : 'success'}
      showIcon
      title={
        isOnlyOne
          ? headline(newest)
          : `Auto budget ran ${String(unseen)} times since you last looked`
      }
      description={
        <Flex vertical align="flex-start" gap={8}>
          {`${isOnlyOne ? '' : 'Last: '}${triggerText(newest.trigger)}, ${formatDayAndTime(newest.startedAt)}.`}
          <Button size="small" onClick={open}>
            See what it did
          </Button>
        </Flex>
      }
      closable={{ 'aria-label': 'Dismiss', onClose: dismiss }}
    />
  );
}
