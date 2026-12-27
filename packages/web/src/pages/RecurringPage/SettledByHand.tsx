import type { RecurringSummary } from '@budget/core';
import { useUndoSettled } from './useUndoSettled.ts';
import { Flex, Typography } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatDate } from '#src/lib/format.ts';
import { PlainButton } from '#src/components/core/PlainButton.tsx';

interface SettledByHandProperties {
  readonly series: RecurringSummary;
}

export function SettledByHand({ series }: SettledByHandProperties) {
  const undo = useUndoSettled(series.id);
  const settled = series.settledByHand;
  if (!settled) {
    return null;
  }
  return (
    <Flex gap={6} align="center">
      <Muted small>
        {formatDate(settled.date)} {settled.dismissed ? 'dismissed' : 'matched by you'}
      </Muted>
      <PlainButton
        aria-label={`Undo for ${series.name}`}
        onClick={() => {
          undo.mutate(settled.date);
        }}
      >
        <Typography.Link style={{ fontSize: '0.75rem' }}>Undo</Typography.Link>
      </PlainButton>
    </Flex>
  );
}
