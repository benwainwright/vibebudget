import { getCurrentMonth, type BudgetCategoryLine, type Category, type CategoryGroup } from '@budget/core';
import { computePartlyFundedBy } from '#src/budget/shown-groups.ts';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import { useBudget, useCategories } from '#src/queries/use-queries.ts';
import { NONE, READY_TO_ASSIGN, SPLIT, buildTransferChoice, type Choice } from './category-choice.ts';
import type { ChoosingProperties } from './types.ts';

interface OwnInput {
  readonly groups: readonly CategoryGroup[];
  readonly categories: readonly Category[];
  readonly lines: ReadonlyMap<string, BudgetCategoryLine>;
}

const compareByOrder = (first: { sortOrder: number }, second: { sortOrder: number }) => first.sortOrder - second.sortOrder;

function listOwnChoices({ groups, categories, lines }: OwnInput): Choice[] {
  return groups.toSorted(compareByOrder).flatMap((group) =>
    categories
      .filter((category) => category.groupId === group.id && !isUnsaved(category.id))
      .toSorted(compareByOrder)
      .map(({ id, name }) => {
        const line = lines.get(id);
        return {
          id,
          name,
          group: group.name,
          available: line?.available ?? null,
          needs: line ? computePartlyFundedBy(line, getCurrentMonth()) : 0,
        };
      }),
  );
}

const listNoneFor = ({ value, isRequired }: Pick<ChoosingProperties, 'value' | 'isRequired'>) =>
  value === null || isRequired === true ? [] : [NONE];

type WantedChoices = Omit<ChoosingProperties, 'onChange'>;

export function useCategoryChoices({ value, first, transferAccounts = [], isRequired, isOwnOnly, onSplit }: WantedChoices): Choice[] {
  const { groups = [], categories = [] } = useCategories().data ?? {};
  const budget = useBudget(getCurrentMonth());
  const lines = new Map(budget.data?.groups.flatMap((group) => group.categories).map((line) => [line.id, line]));
  return [
    ...(first ?? listNoneFor({ value, isRequired })),
    ...(isOwnOnly === true ? [] : [READY_TO_ASSIGN]),
    ...listOwnChoices({ groups, categories, lines }),
    ...transferAccounts.map((account) => buildTransferChoice(account)),
    ...(onSplit ? [SPLIT] : []),
  ];
}
