import { Muted } from '../../Muted/Muted.tsx';
import { money } from '../../../lib/format.ts';

interface SetAsideProperties {
  readonly amount: number;
}

export const SetAside = ({ amount }: SetAsideProperties) => (
  <div>
    <Muted small>{money(amount)} aside</Muted>
  </div>
);
