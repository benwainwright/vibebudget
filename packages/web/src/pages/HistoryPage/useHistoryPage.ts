import { useSearchParams } from 'react-router';
import { HISTORY_SHOWS } from '@budget/core';
import { useHistory } from '../../queries/useHistory.ts';
import { useState } from 'react';
import { useSeen } from './useSeen.ts';

export function useHistoryPage() {
  const [parameters, setParameters] = useSearchParams();
  const show = HISTORY_SHOWS.find((candidate) => candidate === parameters.get('show')) ?? 'all';
  const history = useHistory(show);
  const [toggled, setToggled] = useState<ReadonlyMap<string, boolean>>(new Map());
  useSeen(show === 'all' || show === 'auto');
  const entries = history.data?.pages.flatMap((page) => page.entries) ?? [];
  const opened = parameters.get('run') ?? (show === 'auto' ? entries[0]?.id : null);
  const isOpen = (id: string) => toggled.get(id) ?? id === opened;
  return { setParameters, show, history, toggled, setToggled, entries, isOpen };
}
