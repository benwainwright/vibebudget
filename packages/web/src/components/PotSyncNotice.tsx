import { Button, Flex, Typography } from 'antd';

/** The pot moves about to be made, with a button to stop them. */
export function PotSyncNotice({ moves, onCancel }: { moves: string; onCancel: () => void }) {
  return (
    <Flex vertical gap={8} align="flex-start">
      <Typography.Text>{moves}</Typography.Text>
      <Button size="small" onClick={onCancel}>
        Don’t move
      </Button>
    </Flex>
  );
}
