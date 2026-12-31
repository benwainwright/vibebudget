import { hasText } from '@budget/core';
import { usePots } from '#src/queries/use-queries.ts';
import { Field } from '#src/components/core/Field.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { findPotProblem } from '#src/components/domain/monzo/PotSelect/pot-problem.ts';
import { PotSelect } from '#src/components/domain/monzo/PotSelect/PotSelect.tsx';

interface PotFieldProperties {
  readonly name: string;
  readonly value: string | null;
  readonly groupPotId?: string | null | undefined;
  readonly onChange: (potId: string | null) => void;
}

export function PotField({ name, value, groupPotId = null, onChange }: PotFieldProperties) {
  const status = usePots().data;
  if (!hasText(status?.settings.accountId)) {
    return null;
  }
  const groupPot = status.pots.find((pot) => pot.id === groupPotId)?.name;
  const held = status.plan?.pots.find((pot) => pot.potId === value)?.keptByMinimum ?? 0;
  const heldNote = held > 0 ? ` ${formatMoneyAmount(held)} more stays there, to keep the pot’s minimum.` : '';
  return (
    <Field label="Pot" description={`The Monzo pot its money is kept in.${heldNote}`}>
      {(control) => (
        <PotSelect
          control={control}
          label={`Pot for ${name}`}
          placeholder={hasText(groupPot) ? `${groupPot} (group’s pot)` : 'No pot'}
          value={value}
          pots={status.pots}
          problem={findPotProblem(status)}
          size="middle"
          onChange={onChange}
        />
      )}
    </Field>
  );
}
