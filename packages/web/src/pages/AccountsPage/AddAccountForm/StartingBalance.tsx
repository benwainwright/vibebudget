import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';
import type { useAddAccountForm } from './useAddAccountForm.ts';

interface StartingBalanceProperties extends Readonly<
  Pick<ReturnType<typeof useAddAccountForm>, 'type' | 'balance' | 'setBalance'>
> {
  readonly error: string | undefined;
}

export function StartingBalance({ type, balance, setBalance, error }: StartingBalanceProperties) {
  return (
    <MoneyField
      label="Current balance"
      description={
        type === 'credit'
          ? 'What you owe on the card now, as a negative amount such as -250.00.'
          : 'Money in this account now. It becomes Ready to Assign.'
      }
      value={balance}
      onChange={setBalance}
      error={error}
    />
  );
}
