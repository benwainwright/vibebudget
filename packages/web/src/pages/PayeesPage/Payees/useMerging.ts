import type { PayeeSummary } from '@budget/core';
import { useState } from 'react';

export function useMerging(payees: readonly PayeeSummary[]) {
  const [selected, setSelected] = useState<string[]>([]);
  const [merging, setMerging] = useState<PayeeSummary[] | null>(null);
  const chosen = payees.filter((payee) => selected.includes(payee.name));
  const toggle = (name: string) => {
    setSelected((current) => (current.includes(name) ? current.filter((other) => other !== name) : [...current, name]));
  };
  return { selected, setSelected, merging, setMerging, chosen, toggle };
}
