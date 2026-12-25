import { TextField } from '../../../../components/TextField/TextField.tsx';
import { PayeeField } from '../../../../components/PayeeField/PayeeField.tsx';
import type { useHandEntryForm } from '../useHandEntryForm.ts';
import type { Properties } from '../HandEntryForm.tsx';

type PaidToProperties = Readonly<
  Pick<ReturnType<typeof useHandEntryForm>, 'payee' | 'setPayee' | 'show' | 'problems'> & Pick<Properties, 'pairing'>
>;

export function PaidTo({ payee, setPayee, show, problems, pairing }: PaidToProperties) {
  return pairing ? (
    <TextField label="Paid to" value={payee} onChange={setPayee} disabled />
  ) : (
    <PayeeField label="Paid to" value={payee} onChange={setPayee} error={show(problems.payee)} />
  );
}
