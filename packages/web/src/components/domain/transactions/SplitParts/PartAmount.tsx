import { requirePresent, toDecimalString } from '@budget/core';
import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';
import { findRestOf } from './parts.ts';
import type { SplitPartsProperties } from './SplitParts.tsx';

interface PartAmountProperties extends Pick<SplitPartsProperties, 'parts' | 'total' | 'problems'> {
  readonly index: number;
  readonly onAmount: (amount: string) => void;
}

export function PartAmount({ parts, total, problems, index, onAmount }: PartAmountProperties) {
  const rest = findRestOf({ parts, total });
  const isLast = index === parts.length - 1;
  const left = rest === null ? '' : toDecimalString(rest);
  return (
    <MoneyField
      label={`Amount ${String(index + 1)}`}
      value={isLast ? left : requirePresent(parts.at(index)).amount}
      disabled={isLast}
      error={problems.at(index)?.amount}
      style={{ flex: 1, minWidth: 0 }}
      onChange={onAmount}
    />
  );
}
