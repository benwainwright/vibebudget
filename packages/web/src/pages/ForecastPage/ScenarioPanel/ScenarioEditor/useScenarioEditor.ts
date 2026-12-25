import { Grid } from 'antd';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import {
  monthOf,
  type ScenarioOverlay,
  EMPTY_OVERLAY,
  type Month,
  monthRange,
  addMonths,
  applyScenario,
  type ScenarioInput,
} from '@budget/core';
import { useState, useMemo } from 'react';
import { DEFAULT_MONTHS } from '../ScenarioPanel.tsx';
import { unwrap } from '../../../../api/unwrap.ts';
import { client } from '../../../../api/client.ts';
import { queries } from '../../../../queries/queries.ts';
import { notifySuccess, notifyError } from '../../../../notify/notify.ts';
import { type ScenarioEditorProperties } from './ScenarioEditor.tsx';

export function useScenarioEditor({
  scenario,
  base,
  onChanged,
  onSaved,
  onDeleted,
}: Pick<ScenarioEditorProperties, 'scenario' | 'base' | 'onChanged' | 'onSaved' | 'onDeleted'>) {
  const isNarrow = Grid.useBreakpoint().md === false;
  const queryClient = useQueryClient();
  const thisMonth = monthOf(base.today);
  const [name, setName] = useState(scenario?.name ?? '');
  const [overlay, setOverlay] = useState<ScenarioOverlay>(scenario?.overlay ?? EMPTY_OVERLAY);
  const [count, setCount] = useState(DEFAULT_MONTHS);
  const [shown, setShown] = useState(thisMonth);
  const [cell, setCell] = useState<{ categoryId: string | null; month: Month } | null>(null);
  const [tried, setTried] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const change = (next: ScenarioOverlay) => {
    setOverlay(next);
    onChanged();
  };
  const months = useMemo(
    () => (isNarrow ? [shown] : monthRange(thisMonth, addMonths(thisMonth, count - 1))),
    [isNarrow, shown, thisMonth, count],
  );
  const { recurring: applied } = useMemo(
    () => applyScenario({ input: { ...base, matches: [] }, overlay, today: base.today }),
    [base, overlay],
  );
  const categoryName = (id: string | null) => base.budget.categories.find((category) => category.id === id)?.name ?? 'No category';
  const save = useMutation({
    mutationFn: (json: ScenarioInput) =>
      scenario ? unwrap(client.scenarios[':id'].$put({ param: { id: scenario.id }, json })) : unwrap(client.scenarios.$post({ json })),
    onSuccess: (saved) => {
      queryClient.setQueryData(queries.scenarios().queryKey, (list) => [...(list ?? []).filter((each) => each.id !== saved.id), saved]);
      void queryClient.invalidateQueries({ queryKey: ['scenarios'] });
      void queryClient.invalidateQueries({ queryKey: ['reports', 'forecast'] });
      notifySuccess(`Saved “${saved.name}”`);
      onSaved(saved.id);
    },
    onError: notifyError,
  });
  const remove = useMutation({
    mutationFn: (id: string) => unwrap(client.scenarios[':id'].$delete({ param: { id } })),
    onSuccess: (_item, id) => {
      queryClient.setQueryData(queries.scenarios().queryKey, (list) => list?.filter((each) => each.id !== id));
      onDeleted();
    },
    onError: notifyError,
  });
  const submit = () => {
    setTried(true);
    if (name.trim() !== '') save.mutate({ name: name.trim(), overlay });
  };
  return {
    isNarrow,
    thisMonth,
    name,
    setName,
    overlay,
    count,
    setCount,
    shown,
    setShown,
    cell,
    setCell,
    tried,
    deleting,
    setDeleting,
    change,
    months,
    applied,
    categoryName,
    save,
    remove,
    submit,
  };
}
