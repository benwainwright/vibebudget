import { useState } from 'react';
import { useDrawnRows } from '#src/components/MoreRows/useDrawnRows.ts';
import { usePayees } from '#src/queries/use-queries.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { matchingPayees, tagsOf } from './arrange-payees.ts';
import type { PayeesProperties } from './Payees.tsx';
import { useDuplicates } from './useDuplicates.ts';
import { useMerging } from './useMerging.ts';

export function usePayeeList({ linked }: PayeesProperties) {
  const payees = usePayees();
  const all = payees.data ?? [];
  const [search, setSearch] = useState(linked);
  const [isSearched, setIsSearched] = useState(false);
  const { drawn, showMore } = useDrawnRows(search);
  const matching = matchingPayees({ payees: all, search, linked });
  const searchFor = (text: string) => {
    setIsSearched(true);
    setSearch(text);
  };
  const rows = { shown: matching.slice(0, drawn), hasMore: drawn < matching.length, showMore, knownTags: tagsOf(all) };
  const isNarrow = !useIsAtLeast('sm');
  return { isNarrow, payees, linked, search, searchFor, isSearched, ...rows, ...useMerging(all), ...useDuplicates() };
}

export type PayeeList = ReturnType<typeof usePayeeList>;
