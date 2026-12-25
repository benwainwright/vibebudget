import { Amount } from '../../../../components/Amount.tsx';
import { Muted } from '../../../../components/Muted.tsx';
import { money } from '../../../../lib/format.ts';

interface PaymentAmountProperties {
  readonly amount: number | null;
  readonly isStopped: boolean;
}

export function PaymentAmount({ amount, isStopped }: PaymentAmountProperties) {
  if (amount === null) {
    return <Muted>Any amount</Muted>;
  }
  return isStopped ? <Muted>{money(0)}</Muted> : <Amount value={amount} />;
}
