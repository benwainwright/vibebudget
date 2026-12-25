import type { Transaction } from '@budget/core';
import { formatDate } from '../../../../lib/format.ts';
import { PairOption } from '../PairOption/PairOption.tsx';
import type { usePairPicker } from '../usePairPicker.ts';

interface BankOptionsProperties extends Pick<ReturnType<typeof usePairPicker>, 'accountName' | 'choose'> {
  readonly transactions: readonly Transaction[];
}

export function BankOptions({ transactions, accountName, choose }: Readonly<BankOptionsProperties>) {
  return (
    <div role="list" aria-label="The bank’s transactions">
      {transactions.map((bank) => (
        <PairOption
          key={bank.id}
          testId={`option-${bank.payee}`}
          name={bank.payee}
          detail={`${formatDate(bank.date)} · ${accountName(bank.accountId)}`}
          amount={bank.amount}
          onChoose={() => {
            choose(bank);
          }}
        />
      ))}
    </div>
  );
}
