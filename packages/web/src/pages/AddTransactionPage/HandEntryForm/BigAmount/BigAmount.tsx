import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';
import styles from './BigAmount.module.css';
import { FocusOnceOpen } from '#src/components/core/FocusOnceOpen/FocusOnceOpen.tsx';
import type { HandEntry } from '#src/pages/AddTransactionPage/HandEntryForm/useHandEntryForm.ts';

type BigAmountProperties = Readonly<
  Pick<HandEntry, 'amount' | 'setAmount' | 'show' | 'problems' | 'pairing'>
>;

export function BigAmount({ amount, setAmount, show, problems, pairing }: BigAmountProperties) {
  return (
    <div className={styles['bigAmount']}>
      <FocusOnceOpen>
        <MoneyField
          label="Amount"
          value={amount}
          onChange={setAmount}
          disabled={pairing !== undefined}
          error={show(problems.amount)}
        />
      </FocusOnceOpen>
    </div>
  );
}
