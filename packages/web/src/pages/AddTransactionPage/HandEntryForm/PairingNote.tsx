import { Alert } from 'antd';
import { money } from '../../../lib/format.ts';
import type { Pairing } from './types.ts';

interface PairingNoteProperties {
  readonly pairing: Pairing;
}

export function PairingNote({ pairing }: PairingNoteProperties) {
  const said = money(Math.abs(pairing.bank.amount));
  const typed = money(Math.abs(pairing.typed.amount));
  return (
    <Alert
      type="info"
      showIcon
      title={`The bank says ${said}, not ${typed}`}
      description="Change the parts so they add up to the bank’s amount, then pair them."
    />
  );
}
