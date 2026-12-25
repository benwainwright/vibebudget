import { usePots, useAccounts } from '../../queries/use-queries.ts';
import { Select } from 'antd';
import { definedOnly } from '@budget/core';

export type PotStatus = NonNullable<ReturnType<typeof usePots>['data']>;

export function potProblem(status: PotStatus): string | null {
  if (status.error) return 'Couldn’t load pots';
  return status.pots.length === 0 ? 'No pots found' : null;
}

export function PotSelect({
  id,
  label,
  value,
  placeholder,
  pots,
  problem = null,
  size = 'small',
  onChange,
}: {
  id?: string;
  label: string;
  value: string | null;
  placeholder: string;
  pots: PotStatus['pots'];
  problem?: string | null;
  size?: 'small' | 'middle';
  onChange: (potId: string | null) => void;
}) {
  const spent = new Set(
    useAccounts()
      .data?.filter((account) => account.pot?.spentOn)
      .map((account) => account.pot?.potId),
  );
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
