import { Muted } from '#src/components/core/Muted.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';

interface SetAsideProperties {
  readonly amount: number;
}

export const SetAside = ({ amount }: SetAsideProperties) => (
  <div>
    <Muted small>{formatMoneyAmount(amount)} aside</Muted>
  </div>
);
