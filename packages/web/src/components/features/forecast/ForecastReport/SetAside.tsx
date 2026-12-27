import { Muted } from '#src/components/core/Muted.tsx';
import { money } from '#src/lib/format.ts';

interface SetAsideProperties {
  readonly amount: number;
}

export const SetAside = ({ amount }: SetAsideProperties) => (
  <div>
    <Muted small>{money(amount)} aside</Muted>
  </div>
);
