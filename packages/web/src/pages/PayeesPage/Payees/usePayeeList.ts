import { TRANSFER_PAYEE } from '@budget/core';
import { useDrawnRows } from '#src/components/core/MoreRows/useDrawnRows.ts';
import { usePayees } from '#src/queries/use-queries.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { useRangePick } from '#src/lib/useRangePick.ts';
import { useSorting } from '#src/lib/useSorting.ts';
import { tagsOf } from '#src/components/domain/payees/PayeeTags/tags-of.ts';
import { inPayeeOrder, matchingPayees, SORT_KEYS, USUAL_ORDER } from './arrange-payees.ts';
import type { PayeesProperties } from './Payees.tsx';
import { useDuplicates } from './useDuplicates.ts';
import { useMerging } from './useMerging.ts';
import { usePayeeSearch } from './usePayeeSearch.ts';

export function usePayeeList({ linked }: PayeesProperties) {
  const payees = usePayees();
  const all = payees.data ?? [];
  const { sorted, ...sorting } = useSorting(SORT_KEYS, USUAL_ORDER);
  const { search, searchFor, isSearched } = usePayeeSearch(linked);
  const { drawn, showMore } = useDrawnRows(search);
  const matching = matchingPayees({ payees: inPayeeOrder(all, sorted), search, linked });
  const rows = { shown: matching.slice(0, drawn), hasMore: drawn < matching.length, showMore, knownTags: tagsOf(all) };
  const merging = useMerging(all);
  const names = rows.shown.map(({ name }) => name).filter((name) => name !== TRANSFER_PAYEE);
  const onPick = useRangePick({ ids: names, pick: merging.pick });
  const toggle = (name: string, isRange: boolean) => {
    onPick(name, { isOn: !merging.selected.includes(name), isRange });
  };
  return {
    isNarrow: !useIsAtLeast('xl'),
    payees,
    linked,
    search,
    searchFor,
    isSearched,
    toggle,
    names,
    ...sorting,
    ...rows,
    ...merging,
    ...useDuplicates(),
  };
}

export type PayeeList = ReturnType<typeof usePayeeList>;
