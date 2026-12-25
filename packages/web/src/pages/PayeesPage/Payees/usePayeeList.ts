import { usePayees, useSimilarPayees } from '../../../queries/use-queries.ts';
import { useState } from 'react';
import { type PayeeSummary, inTextOrder } from '@budget/core';
import { useDrawnRows } from '../../../components/MoreRows/useDrawnRows.ts';
import { type PayeesProperties } from './Payees.tsx';

export function usePayeeList({ linked }: PayeesProperties) {
  const payees = usePayees();
  const [search, setSearch] = useState(linked);
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [merging, setMerging] = useState<PayeeSummary[] | null>(null);
  const [checking, setChecking] = useState(false);
  const similar = useSimilarPayees(checking);
  const all = payees.data ?? [];
  const knownTags = [...new Set(all.flatMap((payee) => payee.tags))].toSorted(inTextOrder);
  const typed = search.trim().toLowerCase();
  const matching = all.filter((payee) => payee.name.toLowerCase().includes(typed) || payee.tags.some((tag) => tag.includes(typed)));
  const isLinked = (payee: PayeeSummary) => payee.name === linked;
  const shown = [...matching.filter((payee) => isLinked(payee)), ...matching.filter((payee) => !isLinked(payee))];
  const { drawn, showMore } = useDrawnRows(search);
  const chosen = all.filter((payee) => selected.includes(payee.name));
  const toggle = (name: string, isOn: boolean) => {
    setSelected((current) => (isOn ? [...current, name] : current.filter((other) => other !== name)));
  };
  return {
    payees,
    search,
    setSearch,
    searched,
    setSearched,
    selected,
    setSelected,
    merging,
    setMerging,
    checking,
    setChecking,
    similar,
    all,
    knownTags,
    isLinked,
    shown,
    drawn,
    showMore,
    chosen,
    toggle,
  };
}
