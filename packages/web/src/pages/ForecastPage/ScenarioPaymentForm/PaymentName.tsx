import { FocusOnceOpen } from '#src/components/core/FocusOnceOpen/FocusOnceOpen.tsx';
import { TextField } from '#src/components/core/TextField.tsx';
import type { useScenarioPaymentForm } from './useScenarioPaymentForm.ts';

type PaymentNameProperties = Readonly<Pick<ReturnType<typeof useScenarioPaymentForm>, 'kind' | 'name' | 'setName' | 'problems' | 'show'>>;

export function PaymentName({ kind, name, setName, problems, show }: PaymentNameProperties) {
  return (
    <FocusOnceOpen isWanted={name === ''}>
      <TextField
        label="Name"
        placeholder={kind === 'income' ? 'e.g. Salary' : 'e.g. Gym'}
        value={name}
        onChange={setName}
        maxLength={100}
        error={show(problems.name)}
      />
    </FocusOnceOpen>
  );
}
