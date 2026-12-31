import { ChoiceList } from '#src/components/core/ChoiceList/ChoiceList.tsx';
import type { FieldControl } from '#src/components/core/field-control.ts';
import { pickDefined } from '@budget/core';
import type { PotStatus } from './pot-problem.ts';
import { usePotSelect } from './usePotSelect.ts';

interface PotSelectProperties {
  readonly control?: FieldControl;
  readonly label: string;
  readonly value: string | null;
  readonly placeholder: string;
  readonly pots: PotStatus['pots'];
  readonly problem?: string | null;
  readonly size?: 'small' | 'middle';
  readonly onChange: (potId: string | null) => void;
}

export function PotSelect({ control, label, value, placeholder, pots, problem = null, size = 'small', onChange }: PotSelectProperties) {
  const { spent } = usePotSelect();
  return (
    <ChoiceList
      {...control}
      {...pickDefined({
        status: problem === 'Couldn’t load pots' ? 'error' : undefined,
        value: pots.some((pot) => pot.id === value) ? value : undefined,
      })}
      aria-label={label}
      size={size}
      placeholder={problem ?? placeholder}
      disabled={problem !== null}

      options={pots.filter((pot) => !spent.has(pot.id)).map((pot) => ({ value: pot.id, label: pot.name }))}

      onChange={(potId: string | undefined) => {
        onChange(potId ?? null);
      }}
      allowClear
      style={{ minWidth: 160 }}
    />
  );
}
