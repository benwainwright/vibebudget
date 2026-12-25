import { FocusOnceOpen } from '../../../../components/FocusOnceOpen/FocusOnceOpen.tsx';
import { TextField } from '../../../../components/TextField/TextField.tsx';
import type { useHandEntryForm } from '../useHandEntryForm.ts';
import type { Properties } from '../HandEntryForm.tsx';

type BigAmountProperties = Readonly<
  Pick<ReturnType<typeof useHandEntryForm>, 'amount' | 'setAmount' | 'show' | 'problems'> & Pick<Properties, 'pairing'>
>;

export function BigAmount({ amount, setAmount, show, problems, pairing }: BigAmountProperties) {
  return (
    <div className="big-amount">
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
