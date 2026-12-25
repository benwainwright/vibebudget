import { Muted } from '../../Muted/Muted.tsx';
import { money } from '../../../lib/format.ts';

export const SetAside = ({ amount }: { amount: number }) => (
  <div>
    <Muted small>{money(amount)} aside</Muted>
  </div>
);
