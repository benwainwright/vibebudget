import { Button, Stack, Text } from '@mantine/core';

/** The pot moves about to be made, with a button to stop them. */
export function PotSyncNotice({ moves, onCancel }: { moves: string; onCancel: () => void }) {
  return (
    <Stack gap="xs">
      <Text size="sm">{moves}</Text>
      <Button size="xs" variant="light" onClick={onCancel}>
        Don’t move
      </Button>
    </Stack>
  );
}
