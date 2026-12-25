import { Button, Flex, Typography } from 'antd';

export function PotSyncNotice({ moves, onMove, onCancel }: { moves: string; onMove: () => void; onCancel: () => void }) {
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
