import { useState } from 'react';
import { byName } from './balance-text.ts';
import { type BudgetBalanceProperties } from './BudgetBalance.tsx';

export function useBudgetBalance({ funding }: Pick<BudgetBalanceProperties, 'funding'>) {
  const [all, setAll] = useState(false);
  const short = byName(funding.gaps);
  return { all, setAll, short };
}
