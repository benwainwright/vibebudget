import { Button, Flex } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import type { useSummaryResets } from './useSummaryResets.ts';

type ResetButtonsProperties = Readonly<
  Pick<
    ReturnType<typeof useSummaryResets>,
    'canResetOverfunded' | 'canResetAvailable' | 'setConfirming'
  >
>;

export function ResetButtons({
  canResetOverfunded,
  canResetAvailable,
  setConfirming,
}: ResetButtonsProperties) {
  const askToResetOverfunded = () => {
    setConfirming('overfunded');
  };
  const askToResetAvailable = () => {
    setConfirming('available');
  };
  return (
    <Flex gap={8} align="center">
      <Muted small>Reset</Muted>
      <Button
        size="small"
        aria-label="Reset overfunded"
        disabled={!canResetOverfunded}
        onClick={askToResetOverfunded}
      >
        Overfunded
      </Button>
      <Button
        size="small"
        aria-label="Reset available"
        disabled={!canResetAvailable}
        onClick={askToResetAvailable}
      >
        Available
      </Button>
    </Flex>
  );
}
