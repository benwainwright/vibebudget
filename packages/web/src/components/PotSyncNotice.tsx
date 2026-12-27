import { Button, Flex, Typography } from 'antd';
import type { Pausable } from '#src/lib/pausable.ts';
import { NoticeButtons } from '#src/notify/NoticeButtons/NoticeButtons.tsx';

interface PotSyncNoticeProperties {
  readonly moves: string;
  readonly timer: Pausable;
  readonly onMove: () => void;
  readonly onCancel: () => void;
}

export function PotSyncNotice({ moves, timer, onMove, onCancel }: PotSyncNoticeProperties) {
  return (
    <Flex vertical gap={8} align="flex-start">
      <Typography.Text>{moves}</Typography.Text>
      <NoticeButtons timer={timer}>
        <Button size="small" type="primary" onClick={onMove}>
          Move now
        </Button>
        <Button size="small" onClick={onCancel}>
          Don’t move
        </Button>
      </NoticeButtons>
    </Flex>
  );
}
