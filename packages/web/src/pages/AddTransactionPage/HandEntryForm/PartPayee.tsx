import { TextField } from '../../../components/TextField.tsx';
import type { Part } from './types.ts';
import type { HandEntry } from './useHandEntryForm.ts';

interface PartPayeeProperties extends Pick<HandEntry, 'changePart' | 'payee'> {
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
