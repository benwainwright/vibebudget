import { TextField } from '../../../../components/TextField/TextField.tsx';
import type { Part } from '../HandEntryForm.tsx';
import type { useHandEntryForm } from '../useHandEntryForm.ts';

interface PartPayeeProperties extends Pick<ReturnType<typeof useHandEntryForm>, 'changePart' | 'payee'> {
  readonly index: number;
  readonly part: Part;
}

export function PartPayee({ changePart, payee, index, part }: Readonly<PartPayeeProperties>) {
  return (
    <TextField
      label={`Paid to, for part ${String(index + 1)}`}
      value={part.payee}
      onChange={(value) => {
        changePart(index, { payee: value });
      }}
      placeholder={payee || 'The same as above'}
    />
  );
}
