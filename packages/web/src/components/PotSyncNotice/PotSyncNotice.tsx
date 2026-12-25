import { Flex, Typography, Button } from 'antd';

interface PotSyncNoticeProperties {
  readonly moves: string;
  readonly onMove: () => void;
  readonly onCancel: () => void;
}

export function PotSyncNotice({ moves, onMove, onCancel }: PotSyncNoticeProperties) {
  return (
    <Flex vertical gap={8} align="flex-start">
      <Typography.Text>{moves}</Typography.Text>
      <Flex gap={8}>
        <Button size="small" type="primary" onClick={onMove}>
          Move now
        </Button>
        <Button size="small" onClick={onCancel}>
          Don’t move
        </Button>
      </Flex>
    </Flex>
  );
}
