import { applyScenario, EMPTY_OVERLAY, type Month, type ScenarioOverlay } from '@budget/core';
import { useState } from 'react';
import type { ScenarioEditorProperties } from './types.ts';

interface OpenCell {
  categoryId: string | null;
  month: Month;
}

export function useOverlay({
  scenario,
  base,
  onChanged,
}: Pick<ScenarioEditorProperties, 'scenario' | 'base' | 'onChanged'>) {
  const [overlay, setOverlay] = useState<ScenarioOverlay>(scenario?.overlay ?? EMPTY_OVERLAY);
  const [cell, setCell] = useState<OpenCell | null>(null);
  const { recurring: applied } = applyScenario({
    input: { ...base, matches: [] },
    overlay,
    today: base.today,
  });
  const change = (next: ScenarioOverlay) => {
    setOverlay(next);
    onChanged();
  };
  const categoryName = (id: string | null) =>
    base.budget.categories.find((category) => category.id === id)?.name ?? 'Uncategorised';
  return { overlay, applied, change, cell, setCell, categoryName };
}
