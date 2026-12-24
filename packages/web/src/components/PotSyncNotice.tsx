import { Button, Flex, Typography } from 'antd';

/** The pot moves about to be made, with buttons to make them straight away or stop them. */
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
