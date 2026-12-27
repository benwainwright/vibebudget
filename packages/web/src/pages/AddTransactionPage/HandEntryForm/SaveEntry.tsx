import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import type { HandEntryFormProperties } from './types.ts';
import type { HandEntry } from './useHandEntryForm.ts';

type SaveEntryProperties = Readonly<Pick<HandEntry, 'pairing' | 'isSaving' | 'entered'> & Pick<HandEntryFormProperties, 'onDone'>>;

export function SaveEntry({ pairing, isSaving, entered, onDone }: SaveEntryProperties) {
  return (
    <FormButtons save={pairing ? 'Pair with the bank’s transaction' : 'Add'} entered={entered} onCancel={onDone} isSaving={isSaving} />
  );
}
