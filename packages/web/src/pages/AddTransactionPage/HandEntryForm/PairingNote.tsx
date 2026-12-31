import { Notice } from '#src/components/core/Notice.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';
import type { Pairing } from './types.ts';

interface PairingNoteProperties {
  readonly pairing: Pairing;
}

export function PairingNote({ pairing }: PairingNoteProperties) {
  const said = formatMoneyAmount(Math.abs(pairing.bank.amount));
  const typed = formatMoneyAmount(Math.abs(pairing.typed.amount));
  return (
    <Notice
      type="info"
      showIcon
      title={`The bank says ${said}, not ${typed}`}
      description="The last part takes the difference. Change the parts if that’s not right, then pair them."
    />
  );
}
