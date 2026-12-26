import { TRANSFER_PAYEE } from '@budget/core';
import { useState } from 'react';
import { useDrawnRows } from '#src/components/MoreRows/useDrawnRows.ts';
import { usePayees } from '#src/queries/use-queries.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { useRangePick } from '#src/lib/useRangePick.ts';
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
  const { pick, ...merging } = useMerging(all);
  const names = rows.shown.map(({ name }) => name).filter((name) => name !== TRANSFER_PAYEE);
  const onPick = useRangePick({ ids: names, pick });
  const toggle = (name: string, isRange: boolean) => {
    onPick(name, { isOn: !merging.selected.includes(name), isRange });
  };
  const isNarrow = !useIsAtLeast('xl');
  return { isNarrow, payees, linked, search, searchFor, isSearched, toggle, ...rows, ...merging, ...useDuplicates() };
}

export type PayeeList = ReturnType<typeof usePayeeList>;
