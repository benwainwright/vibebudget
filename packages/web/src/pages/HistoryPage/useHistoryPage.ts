import { useSearchParams } from 'react-router';
import { HISTORY_SHOWS, type HistoryShow } from '@budget/core';
import { useLastSettled } from '#src/components/core/Outdated/useLastSettled.ts';
import { useHistory } from '#src/queries/useHistory.ts';
import { useState } from 'react';
import { groupByDay } from './by-day.ts';
import { useSeen } from './useSeen.ts';

export function useHistoryPage() {
  const [parameters, setParameters] = useSearchParams();
  const show = HISTORY_SHOWS.find((candidate) => candidate === parameters.get('show')) ?? 'all';
  const history = useHistory(show);
  const listed = useLastSettled(show, !history.isPlaceholderData);
  const [toggled, setToggled] = useState<ReadonlyMap<string, boolean>>(new Map());
  useSeen(show === 'all' || show === 'auto');
  const entries = history.data?.pages.flatMap((page) => page.entries) ?? [];
  const opened = parameters.get('run') ?? (listed === 'auto' ? entries[0]?.id : null);
  const isOpen = (id: string) => toggled.get(id) ?? id === opened;
  const toggle = (id: string) => {
    setToggled(new Map(toggled).set(id, !isOpen(id)));
  };
  const choose = (value: HistoryShow) => {
    setParameters(value === 'all' ? {} : { show: value }, { replace: true });
  };
  return { choose, show, listed, history, days: groupByDay(entries), toggle, isOpen };
}
