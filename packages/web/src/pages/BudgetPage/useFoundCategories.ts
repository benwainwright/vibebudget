import type { BudgetGroupLine } from '@budget/core';
import { useDeferredValue, useState } from 'react';
import { listFundedGroups, searchGroups } from '#src/budget/budget-groups.ts';
import { useFundedOnly } from '#src/budget/useFundedOnly.ts';

export function useFoundCategories<Group extends BudgetGroupLine>(visible: Group[]) {
  const [search, setSearch] = useState('');
  const [isFundedOnly, setIsFundedOnly] = useFundedOnly();
  const sought = useDeferredValue(search);
  const found = searchGroups(isFundedOnly ? listFundedGroups(visible) : visible, sought);
  return {
    search,
    setSearch,
    isFundedOnly,
    setIsFundedOnly,
    isSearching: sought.trim() !== '',
    found,
    isNothingFound: visible.length > 0 && found.length === 0,
  };
}
