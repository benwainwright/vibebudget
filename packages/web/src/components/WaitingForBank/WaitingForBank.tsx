import { Card } from 'antd';
import { CardTitle } from '#src/components/CardTitle.tsx';
import { Muted } from '#src/components/Muted.tsx';
import { PairPanel } from './PairPanel.tsx';
import { useWaitingForBank } from './useWaitingForBank.ts';
import { WaitingRow } from './WaitingRow.tsx';

export function WaitingForBank() {
  const { list, opened, describe, open, close } = useWaitingForBank();
  if (list.length === 0) {
    return null;
  }
  return (
    <Card
      title={<CardTitle>Waiting for the bank</CardTitle>}
      extra={<Muted small>Choose one to pair it yourself</Muted>}
      data-testid="waiting-for-bank"
    >
      <div role="list" aria-label="Waiting for the bank">
        {list.map((transaction) => (
          <WaitingRow
            key={transaction.id}
            transaction={transaction}
            {...describe(transaction)}
            onOpen={() => {
              open(transaction.id);
            }}
          />
        ))}
      </div>
      <PairPanel opened={opened} onClose={close} />
    </Card>
  );
}
