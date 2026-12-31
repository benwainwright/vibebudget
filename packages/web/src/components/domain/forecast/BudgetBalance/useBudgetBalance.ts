import { useState } from 'react';
import { groupByName } from './balance-text.ts';
import type { BudgetBalanceProperties } from './BudgetBalance.tsx';

export function useBudgetBalance({ funding }: Pick<BudgetBalanceProperties, 'funding'>) {
  const [isListed, setIsListed] = useState(false);
  const toggleList = () => {
    setIsListed(!isListed);
  };
  return { isListed, toggleList, short: groupByName(funding.gaps) };
}
