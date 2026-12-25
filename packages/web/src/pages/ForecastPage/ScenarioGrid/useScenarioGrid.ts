import { useState, useMemo } from 'react';
import { scenarioMonth, EMPTY_OVERLAY } from '@budget/core';
import { type ScenarioGridProperties } from './ScenarioGrid.tsx';

const inOrder = <T extends { sortOrder: number; name: string }>(items: readonly T[]) =>
  items.toSorted((first, second) => first.sortOrder - second.sortOrder || first.name.localeCompare(second.name));

export function useScenarioGrid({ base, overlay, months }: Pick<ScenarioGridProperties, 'base' | 'overlay' | 'months'>) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const real = useMemo(
    () => months.map((month) => scenarioMonth({ base, overlay: EMPTY_OVERLAY, month, today: base.today })),
    [base, months],
  );
  const planned = useMemo(() => months.map((month) => scenarioMonth({ base, overlay, month, today: base.today })), [base, overlay, months]);
  const groups = inOrder(base.budget.groups)
    .map((group) => ({
      ...group,
      categories: inOrder(base.budget.categories.filter((category) => category.groupId === group.id)),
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
