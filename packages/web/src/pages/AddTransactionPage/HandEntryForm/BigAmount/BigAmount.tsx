import styles from './BigAmount.module.css';
import { FocusOnceOpen } from '#src/components/FocusOnceOpen/FocusOnceOpen.tsx';
import { TextField } from '#src/components/TextField.tsx';
import type { HandEntry } from '#src/pages/AddTransactionPage/HandEntryForm/useHandEntryForm.ts';

type BigAmountProperties = Readonly<Pick<HandEntry, 'amount' | 'setAmount' | 'show' | 'problems' | 'pairing'>>;

export function BigAmount({ amount, setAmount, show, problems, pairing }: BigAmountProperties) {
  return (
    <div className={styles['bigAmount']}>
      <FocusOnceOpen>
        <TextField
          label="Amount"
          value={amount}
          onChange={setAmount}
          inputMode="decimal"
          placeholder="0.00"
          disabled={pairing !== undefined}
          error={show(problems.amount)}
        />
      </FocusOnceOpen>
    </div>
  );
}
