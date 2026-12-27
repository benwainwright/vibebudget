import { Flex } from 'antd';
import { BigAmount } from './BigAmount/BigAmount.tsx';
import { DirectionChoice } from './DirectionChoice.tsx';
import { PaidTo } from './PaidTo.tsx';
import { PairingNote } from './PairingNote.tsx';
import { SaveEntry } from './SaveEntry.tsx';
import { EntryCategory } from './EntryCategory.tsx';
import type { HandEntryFormProperties } from './types.ts';
import { useHandEntryForm } from './useHandEntryForm.ts';
import { WhereAndWhen } from './WhereAndWhen.tsx';

export function HandEntryForm({ accounts, pairing, onDone }: HandEntryFormProperties) {
  const entry = useHandEntryForm({ accounts, pairing, onDone });
  return (
    <form onSubmit={entry.submit}>
      <Flex vertical gap={16}>
        {pairing ? <PairingNote pairing={pairing} /> : <DirectionChoice {...entry} />}
        <BigAmount {...entry} />
        {!entry.isTransfer && <PaidTo {...entry} />}
        <EntryCategory entry={entry} />
        {!pairing && <WhereAndWhen {...entry} />}
        <SaveEntry {...entry} onDone={onDone} />
      </Flex>
    </form>
  );
}
