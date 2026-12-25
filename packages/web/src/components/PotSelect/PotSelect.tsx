import type { usePots } from '#src/queries/use-queries.ts';
import { Select } from 'antd';
import { definedOnly, hasText } from '@budget/core';
import { usePotSelect } from './usePotSelect.ts';

export type PotStatus = NonNullable<ReturnType<typeof usePots>['data']>;

export function potProblem(status: PotStatus): string | null {
  if (hasText(status.error)) {
    return 'Couldn’t load pots';
  }
  return status.pots.length === 0 ? 'No pots found' : null;
}

interface PotSelectProperties {
  readonly id?: string;
  readonly label: string;
  readonly value: string | null;
  readonly placeholder: string;
  readonly pots: PotStatus['pots'];
  readonly problem?: string | null;
  readonly size?: 'small' | 'middle';
  readonly onChange: (potId: string | null) => void;
}

export function PotSelect({ id, label, value, placeholder, pots, problem = null, size = 'small', onChange }: PotSelectProperties) {
  const { spent } = usePotSelect();
  return (
    <Select
      {...definedOnly({
        id,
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
