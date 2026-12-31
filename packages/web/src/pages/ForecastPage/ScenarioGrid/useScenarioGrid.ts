import { useState } from 'react';
import { buildScenarioMonth, EMPTY_OVERLAY, computeFirstDifference } from '@budget/core';
import type { ScenarioGridProperties } from './ScenarioGrid.tsx';

const listInOrder = <Value extends { sortOrder: number; name: string }>(items: readonly Value[]) =>
  items.toSorted((first, second) => computeFirstDifference(first.sortOrder - second.sortOrder, first.name.localeCompare(second.name)));

export function useScenarioGrid({ base, overlay, months }: Pick<ScenarioGridProperties, 'base' | 'overlay' | 'months'>) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const real = months.map((month) => buildScenarioMonth({ base, overlay: EMPTY_OVERLAY, month, today: base.today }));
  const planned = months.map((month) => buildScenarioMonth({ base, overlay, month, today: base.today }));
  const groups = listInOrder(base.budget.groups)
    .map((group) => ({
      ...group,
      categories: listInOrder(base.budget.categories.filter((category) => category.groupId === group.id)),
    }))
    .filter((group) => group.categories.length > 0);
  const toggle = (id: string) => {
    const next = new Set(closed);
    if (!next.delete(id)) {
      next.add(id);
    }
    setClosed(next);
  };
  return { closed, real, planned, groups, toggle };
}

export type Grid = ReturnType<typeof useScenarioGrid>;

export type PlannedMonth = Grid['planned'][number];

export type GridGroup = Grid['groups'][number];
