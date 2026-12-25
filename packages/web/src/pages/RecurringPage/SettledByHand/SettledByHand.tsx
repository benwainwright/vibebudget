import type { RecurringSummary } from '@budget/core';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { SETTLING_AFFECTS } from '../../../components/OverduePayment/settling-affects.ts';
import { updateList } from '../../../cache/lists.ts';
import { Flex, Typography } from 'antd';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { formatDate } from '../../../lib/format.ts';
import { PlainButton } from '../../../components/PlainButton/PlainButton.tsx';

interface SettledByHandProperties {
  readonly series: RecurringSummary;
}

export function SettledByHand({ series }: SettledByHandProperties) {
  const undo = useOptimistic({
    mutationFn: (date: string) => unwrap(client.recurring[':id'].payments[':date'].$delete({ param: { id: series.id, date } })),
    affects: SETTLING_AFFECTS,
    update: (queryClient) => {
      updateList<RecurringSummary>({
        queryClient,
        queryKey: ['recurring'],
        change: (list) => list.map((other) => (other.id === series.id ? { ...other, settledByHand: null } : other)),
      });
    },
  });
  const settled = series.settledByHand;
  if (!settled) return null;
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
        <Typography.Link style={{ fontSize: 12 }}>Undo</Typography.Link>
      </PlainButton>
    </Flex>
  );
}
