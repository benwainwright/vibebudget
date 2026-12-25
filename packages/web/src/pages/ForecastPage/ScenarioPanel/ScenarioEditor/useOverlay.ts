import { applyScenario, EMPTY_OVERLAY, type Month, type ScenarioOverlay } from '@budget/core';
import { useMemo, useState } from 'react';
import type { ScenarioEditorProperties } from './ScenarioEditor.tsx';

interface OpenCell {
  categoryId: string | null;
  month: Month;
}

export function useOverlay({ scenario, base, onChanged }: Pick<ScenarioEditorProperties, 'scenario' | 'base' | 'onChanged'>) {
  const [overlay, setOverlay] = useState<ScenarioOverlay>(scenario?.overlay ?? EMPTY_OVERLAY);
  const [cell, setCell] = useState<OpenCell | null>(null);
  const { recurring: applied } = useMemo(
    () => applyScenario({ input: { ...base, matches: [] }, overlay, today: base.today }),
    [base, overlay],
  );
  const change = (next: ScenarioOverlay) => {
    setOverlay(next);
    onChanged();
  };
  const categoryName = (id: string | null) => base.budget.categories.find((category) => category.id === id)?.name ?? 'No category';
  return { overlay, applied, change, cell, setCell, categoryName };
}
