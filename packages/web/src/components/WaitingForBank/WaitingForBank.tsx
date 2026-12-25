import { Card } from 'antd';
import { money } from '../../lib/format.ts';
import { CardTitle } from '../CardTitle/CardTitle.tsx';
import { Muted } from '../Muted/Muted.tsx';
import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { PairPicker } from './PairPicker/PairPicker.tsx';
import { useWaitingForBank } from './useWaitingForBank.ts';
import { WaitingRow } from './WaitingRow/WaitingRow.tsx';

export function WaitingForBank() {
  const { list, opened, describe, open, close } = useWaitingForBank();
  if (list.length === 0) return null;
  return (
    <Card
      title={<CardTitle>Waiting for the bank</CardTitle>}
      extra={<Muted small>Tap one to pair it yourself</Muted>}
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
      <SlideIn
        open={opened !== undefined}
        onClose={close}
        title={opened ? `Pair “${opened.payee}”, ${money(Math.abs(opened.amount))}` : ''}
      >
        {opened && <PairPicker typed={opened} onDone={close} />}
      </SlideIn>
    </Card>
  );
}
