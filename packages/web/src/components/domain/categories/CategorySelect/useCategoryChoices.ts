import {
  currentMonth,
  type BudgetCategoryLine,
  type Category,
  type CategoryGroup,
} from '@budget/core';
import { partlyFundedBy } from '#src/budget/shown-groups.ts';
import { useBudget, useCategories } from '#src/queries/use-queries.ts';
import { NONE, READY_TO_ASSIGN, SPLIT, transferChoice, type Choice } from './category-choice.ts';
import type { ChoosingProperties } from './types.ts';

interface OwnInput {
  readonly groups: readonly CategoryGroup[];
  readonly categories: readonly Category[];
  readonly lines: ReadonlyMap<string, BudgetCategoryLine>;
}

const byOrder = (first: { sortOrder: number }, second: { sortOrder: number }) =>
  first.sortOrder - second.sortOrder;

function ownChoices({ groups, categories, lines }: OwnInput): Choice[] {
  return groups.toSorted(byOrder).flatMap((group) =>
    categories
      .filter((category) => category.groupId === group.id)
      .toSorted(byOrder)
      .map(({ id, name }) => {
        const line = lines.get(id);
        return {
          id,
          name,
          group: group.name,
          available: line?.available ?? null,
          needs: line ? partlyFundedBy(line, currentMonth()) : 0,
        };
      }),
  );
}

const noneFor = ({ value, isRequired }: Pick<ChoosingProperties, 'value' | 'isRequired'>) =>
  value === null || isRequired === true ? [] : [NONE];

type WantedChoices = Omit<ChoosingProperties, 'onChange'>;

export function useCategoryChoices({
  value,
  first,
  transferAccounts = [],
  isRequired,
  isOwnOnly,
  onSplit,
}: WantedChoices): Choice[] {
  const { groups = [], categories = [] } = useCategories().data ?? {};
  const budget = useBudget(currentMonth());
  const lines = new Map(
    budget.data?.groups.flatMap((group) => group.categories).map((line) => [line.id, line]),
  );
  return [
    ...(first ?? noneFor({ value, isRequired })),
    ...(isOwnOnly === true ? [] : [READY_TO_ASSIGN]),
    ...ownChoices({ groups, categories, lines }),
    ...transferAccounts.map((account) => transferChoice(account)),
    ...(onSplit ? [SPLIT] : []),
  ];
}
