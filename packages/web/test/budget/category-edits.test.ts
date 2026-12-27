import { required } from '@budget/core';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import type { CategoriesData } from '#src/budget/arrange-budget.ts';
import {
  CATEGORY_ADDITION,
  CATEGORY_CHANGE,
  CATEGORY_MOVE,
  CATEGORY_REMOVAL,
} from '#src/budget/category-edits.ts';
import {
  GROUP_ADDITION,
  GROUP_CHANGE,
  GROUP_ORDER,
  GROUP_REMOVAL,
} from '#src/budget/group-edits.ts';
import { budgetOf, line, savedCategory, savedGroup } from '#test/support/budget-lines.ts';

function cache() {
  const queryClient = new QueryClient();
  queryClient.setQueryData<CategoriesData>(['categories'], {
    groups: [savedGroup('Bills', 1), savedGroup('Fun', 2)],
    categories: [
      savedCategory('power', { groupId: 'Bills', sortOrder: 2 }),
      savedCategory('rent', { groupId: 'Bills', sortOrder: 1 }),
      savedCategory('games', { groupId: 'Fun', sortOrder: 3 }),
    ],
  });
  queryClient.setQueryData(
    ['budget', '2026-12'],
    budgetOf('2026-12', {
      Bills: [
        line('rent', { assigned: 500, activity: -200, available: 300 }),
        line('power', { assigned: 200, activity: -30, available: 170 }),
      ],
      Fun: [line('games', { assigned: 50, activity: -10, available: 40 })],
    }),
  );
  const budget = () =>
    required(queryClient.getQueryData<ReturnType<typeof budgetOf>>(['budget', '2026-12']));
  return {
    queryClient,
    saved: () => required(queryClient.getQueryData<CategoriesData>(['categories'])),
    budget,
    shown: () =>
      budget().groups.map(({ name, categories }) => [
        name,
        categories.map((category) => category.name),
      ]),
  };
}

describe('changing a category before it’s saved', () => {
  it('puts a new one last in its group, with nothing in it', () => {
    const { queryClient, shown, budget } = cache();
    CATEGORY_ADDITION.update(queryClient, { groupId: 'Bills', name: 'Water' });
    expect(shown()).toEqual([
      ['Bills', ['rent', 'power', 'Water']],
      ['Fun', ['games']],
    ]);
    expect(budget().groups[0]).toMatchObject({ assigned: 700, activity: -230, available: 470 });
    expect(budget().groups[0]?.categories.at(-1)).toMatchObject({
      assigned: 0,
      target: null,
      targetSetHere: false,
      targetSnoozed: false,
    });
  });

  it('renames only that one', () => {
    const { queryClient, shown, saved } = cache();
    CATEGORY_CHANGE.update(queryClient, { id: 'power', name: 'Electricity', hidden: true });
    expect(shown()).toEqual([
      ['Bills', ['rent', 'Electricity']],
      ['Fun', ['games']],
    ]);
    expect(saved().categories.map(({ hidden }) => hidden)).toEqual([true, false, false]);
  });

  it('takes away only that one, and its money from the group', () => {
    const { queryClient, shown, budget } = cache();
    CATEGORY_REMOVAL.update(queryClient, { id: 'rent', moveTo: null });
    expect(shown()).toEqual([
      ['Bills', ['power']],
      ['Fun', ['games']],
    ]);
    expect(budget().groups[0]).toMatchObject({ assigned: 200, activity: -30, available: 170 });
  });

  it('moves one to another group, in the order it was dropped', () => {
    const { queryClient, shown, saved, budget } = cache();
    CATEGORY_MOVE.update(queryClient, { id: 'rent', groupId: 'Fun', ids: ['rent', 'games'] });
    expect(shown()).toEqual([
      ['Bills', ['power']],
      ['Fun', ['rent', 'games']],
    ]);
    expect(saved().categories.map(({ sortOrder }) => sortOrder)).toEqual([2, 1, 2]);
    expect(budget().groups[1]).toMatchObject({ assigned: 550, available: 340 });
  });

  it('reorders one within its group', () => {
    const { queryClient, shown } = cache();
    CATEGORY_MOVE.update(queryClient, { id: 'rent', groupId: null, ids: ['power', 'rent'] });
    expect(shown()).toEqual([
      ['Bills', ['power', 'rent']],
      ['Fun', ['games']],
    ]);
  });
});

describe('changing a group before it’s saved', () => {
  it('adds an empty one at the end', () => {
    const { queryClient, budget } = cache();
    GROUP_ADDITION.update(queryClient, 'Travel');
    expect(budget().groups.at(-1)).toMatchObject({
      name: 'Travel',
      assigned: 0,
      activity: 0,
      available: 0,
      categories: [],
    });
  });

  it('renames only that one', () => {
    const { queryClient, budget } = cache();
    GROUP_CHANGE.update(queryClient, { id: 'Fun', name: 'Play' });
    expect(budget().groups.map(({ name }) => name)).toEqual(['Bills', 'Play']);
  });

  it('takes away that one and its categories', () => {
    const { queryClient, shown, saved } = cache();
    GROUP_REMOVAL.update(queryClient, { id: 'Bills', moveTo: null });
    expect(shown()).toEqual([['Fun', ['games']]]);
    expect(saved().categories.map(({ id }) => id)).toEqual(['games']);
  });

  it('puts them in the order they were dropped', () => {
    const { queryClient, budget, saved } = cache();
    GROUP_ORDER.update(queryClient, ['Fun', 'Bills']);
    expect(budget().groups.map(({ name }) => name)).toEqual(['Fun', 'Bills']);
    expect(saved().groups.map(({ sortOrder }) => sortOrder)).toEqual([1, 2]);
  });

  it('leaves a month that hasn’t been read alone', () => {
    const { queryClient } = cache();
    queryClient.setQueryDefaults(['budget', '2027-01'], {});
    GROUP_ORDER.update(queryClient, ['Fun', 'Bills']);
    expect(queryClient.getQueryData(['budget', '2027-01'])).toBeUndefined();
  });
});
