import { TextField } from '#src/components/core/TextField.tsx';
import { PayeeField } from '#src/components/domain/transactions/PayeeField/PayeeField.tsx';
import type { HandEntry } from './useHandEntryForm.ts';

type PaidToProperties = Readonly<
  Pick<HandEntry, 'payee' | 'setPayee' | 'show' | 'problems' | 'pairing'>
>;

export function PaidTo({ payee, setPayee, show, problems, pairing }: PaidToProperties) {
  return pairing ? (
    <TextField label="Payee" value={payee} onChange={setPayee} disabled />
  ) : (
    <PayeeField label="Payee" value={payee} onChange={setPayee} error={show(problems.payee)} />
  );
}
