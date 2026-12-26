import { TextField } from '#src/components/TextField.tsx';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type EditDateProperties = Readonly<Pick<ReturnType<typeof useEditTransactionForm>, 'date' | 'setDate'>>;

export function EditDate({ date, setDate }: EditDateProperties) {
  return <TextField label="Date" type="date" value={date} onChange={setDate} required />;
}
