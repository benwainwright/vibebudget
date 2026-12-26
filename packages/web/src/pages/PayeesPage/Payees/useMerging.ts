import type { PayeeSummary } from '@budget/core';
import { useState } from 'react';

export function useMerging(payees: readonly PayeeSummary[]) {
  const [selected, setSelected] = useState<string[]>([]);
  const [merging, setMerging] = useState<PayeeSummary[] | null>(null);
  const chosen = payees.filter((payee) => selected.includes(payee.name));
  const pick = (names: readonly string[], isOn: boolean) => {
    setSelected((current) => {
      const others = current.filter((name) => !names.includes(name));
      return isOn ? [...others, ...names] : others;
    });
  };
  return { selected, setSelected, merging, setMerging, chosen, pick };
}
