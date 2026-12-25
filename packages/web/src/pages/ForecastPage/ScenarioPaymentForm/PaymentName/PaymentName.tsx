import { FocusOnceOpen } from '../../../../components/FocusOnceOpen/FocusOnceOpen.tsx';
import { TextField } from '../../../../components/TextField/TextField.tsx';
import type { useScenarioPaymentForm } from '../useScenarioPaymentForm.ts';

type PaymentNameProperties = Readonly<Pick<ReturnType<typeof useScenarioPaymentForm>, 'kind' | 'name' | 'setName'>>;

export function PaymentName({ kind, name, setName }: PaymentNameProperties) {
  return (
    <FocusOnceOpen>
      <TextField
        label="Name"
        placeholder={kind === 'income' ? 'e.g. Salary' : 'e.g. Gym'}
        value={name}
        onChange={setName}
        maxLength={100}
      />
    </FocusOnceOpen>
  );
}
