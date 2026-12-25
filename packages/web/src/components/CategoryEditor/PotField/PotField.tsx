import { usePots } from '../../../queries/use-queries.ts';
import { Field } from '../../Field/Field.tsx';
import { money } from '../../../lib/format.ts';
import { PotSelect, potProblem } from '../../PotSelect/PotSelect.tsx';

export function PotField({
  name,
  value,
  groupPotId = null,
  onChange,
}: {
  name: string;
  value: string | null;
  groupPotId?: string | null | undefined;
  onChange: (potId: string | null) => void;
}) {
  const status = usePots().data;
  if (!status?.settings.accountId) return null;
  const groupPot = status.pots.find((pot) => pot.id === groupPotId)?.name;
  const held = status.plan?.pots.find((pot) => pot.potId === value)?.keptByMinimum ?? 0;
  return (
    <Field
      label="Pot"
      description={`The Monzo pot its money is kept in.${held > 0 ? ` ${money(held)} more stays there, to keep the pot’s minimum.` : ''}`}
    >
      {(id) => (
        <PotSelect
          id={id}
          label={`Pot for ${name}`}
          placeholder={groupPot ? `${groupPot} (group’s pot)` : 'No pot'}
          value={value}
          pots={status.pots}
          problem={potProblem(status)}
          size="middle"
          onChange={onChange}
        />
      )}
    </Field>
  );
}
