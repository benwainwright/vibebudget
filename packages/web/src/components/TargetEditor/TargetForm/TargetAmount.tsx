import { FocusOnceOpen } from '#src/components/FocusOnceOpen/FocusOnceOpen.tsx';
import { TextField } from '#src/components/TextField.tsx';
import type { useTargetForm } from './useTargetForm.ts';

type TargetAmountProperties = Readonly<Pick<ReturnType<typeof useTargetForm>, 'kind' | 'text' | 'setText' | 'setProblem'>>;

export function TargetAmount({ kind, text, setText, setProblem }: TargetAmountProperties) {
  return (
    <FocusOnceOpen>
      <TextField
        label={kind === 'custom' ? 'Amount' : 'I need'}
        value={text}
        onChange={(next) => {
          setText(next);
          setProblem(null);
        }}
        inputMode="decimal"
        placeholder="£0.00"
      />
    </FocusOnceOpen>
  );
}
