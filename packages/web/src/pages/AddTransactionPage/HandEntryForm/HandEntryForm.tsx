import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { BigAmount } from './BigAmount/BigAmount.tsx';
import { DirectionField } from '#src/components/domain/transactions/DirectionField.tsx';
import { PaidTo } from './PaidTo.tsx';
import { PairingNote } from './PairingNote.tsx';
import { SaveEntry } from './SaveEntry.tsx';
import { EntryNote } from './EntryNote.tsx';
import { EntryCategory } from './EntryCategory.tsx';
import type { HandEntryFormProperties } from './types.ts';
import { useHandEntryForm } from './useHandEntryForm.ts';
import { WhereAndWhen } from './WhereAndWhen.tsx';

export function HandEntryForm({ accounts, pairing, onDone }: HandEntryFormProperties) {
  const entry = useHandEntryForm({ accounts, pairing, onDone });
  return (
    <PanelForm onSubmit={entry.submit} buttons={<SaveEntry {...entry} onDone={onDone} />}>
      {!pairing && <EntryNote />}
      {pairing ? <PairingNote pairing={pairing} /> : <DirectionField value={entry.direction} onChange={entry.setDirection} />}
      <BigAmount {...entry} />
      {!entry.isTransfer && <PaidTo {...entry} />}
      <EntryCategory entry={entry} />
      {!pairing && <WhereAndWhen {...entry} />}
    </PanelForm>
  );
}
