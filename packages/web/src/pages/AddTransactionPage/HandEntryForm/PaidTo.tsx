import { TextField } from '../../../components/TextField.tsx';
import { PayeeField } from '../../../components/PayeeField/PayeeField.tsx';
import type { HandEntry } from './useHandEntryForm.ts';

type PaidToProperties = Readonly<Pick<HandEntry, 'payee' | 'setPayee' | 'show' | 'problems' | 'pairing'>>;

export function PaidTo({ payee, setPayee, show, problems, pairing }: PaidToProperties) {
  return pairing ? (
    <TextField label="Paid to" value={payee} onChange={setPayee} disabled />
  ) : (
    <PayeeField label="Paid to" value={payee} onChange={setPayee} error={show(problems.payee)} />
  );
}
