import { Amount } from '#src/components/domain/money/Amount.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';

interface PaymentAmountProperties {
  readonly amount: number | null;
  readonly isStopped: boolean;
}

export function PaymentAmount({ amount, isStopped }: PaymentAmountProperties) {
  if (amount === null) {
    return <Muted>Any amount</Muted>;
  }
  return isStopped ? <Muted>{formatMoneyAmount(0)}</Muted> : <Amount value={amount} />;
}
