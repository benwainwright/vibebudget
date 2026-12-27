import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import type { HandEntryFormProperties } from './types.ts';
import type { HandEntry } from './useHandEntryForm.ts';

type SaveEntryProperties = Readonly<
  Pick<HandEntry, 'pairing' | 'isSaving'> & Pick<HandEntryFormProperties, 'onDone'>
>;

export function SaveEntry({ pairing, isSaving, onDone }: SaveEntryProperties) {
  return (
    <>
      <FormButtons
        save={pairing ? 'Pair with the bank’s transaction' : 'Add'}
        onCancel={onDone}
        isSaving={isSaving}
      />
      {!pairing && (
        <Muted small>
          In an account the bank sends transactions for, it waits on the home page until the bank’s
          one arrives, then the two become one: the bank’s amount and date, with the payee and
          category you chose.
        </Muted>
      )}
    </>
  );
}
