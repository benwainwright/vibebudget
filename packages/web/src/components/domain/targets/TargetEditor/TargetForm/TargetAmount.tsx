import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';
import { FocusOnceOpen } from '#src/components/core/FocusOnceOpen/FocusOnceOpen.tsx';
import type { useTargetForm } from './useTargetForm.ts';

type TargetAmountProperties = Readonly<
  Pick<ReturnType<typeof useTargetForm>, 'kind' | 'text' | 'setText' | 'problems' | 'show'> & { isNew: boolean }
>;

export function TargetAmount({ kind, text, setText, problems, show, isNew }: TargetAmountProperties) {
  return (
    <FocusOnceOpen isWanted={isNew}>
      <MoneyField label={kind === 'custom' ? 'Amount' : 'I need'} value={text} onChange={setText} error={show(problems.amount)} />
    </FocusOnceOpen>
  );
}
