import { TextField } from '../../../../components/TextField/TextField.tsx';
import type { useAddAccountForm } from '../useAddAccountForm.ts';

type StartingBalanceProperties = Readonly<Pick<ReturnType<typeof useAddAccountForm>, 'type' | 'balance' | 'setBalance'>>;

export function StartingBalance({ type, balance, setBalance }: StartingBalanceProperties) {
  return (
    <TextField
      label="Current balance"
      description={
        type === 'credit'
          ? 'What you owe on the card now, as a negative amount such as -250.00.'
          : 'Money in this account now. It becomes Ready to Assign.'
      }
      value={balance}
      onChange={setBalance}
    />
  );
}
