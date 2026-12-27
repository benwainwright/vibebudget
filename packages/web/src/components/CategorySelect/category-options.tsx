import { TRANSFER_CATEGORY_ID, type CategoryGroup, type Category, type Account, INCOME_CATEGORY_ID, hasText } from '@budget/core';

const TRANSFER_PREFIX = `${TRANSFER_CATEGORY_ID}:`;

export function toChoice(categoryId: string | null, transferAccountId: string | null): string | null {
  return categoryId === TRANSFER_CATEGORY_ID && hasText(transferAccountId) ? `${TRANSFER_PREFIX}${transferAccountId}` : categoryId;
}

export function fromChoice(choice: string | null): { categoryId: string | null; transferAccountId: string | null } {
  return choice?.startsWith(TRANSFER_PREFIX) === true
    ? { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: choice.slice(TRANSFER_PREFIX.length) }
    : { categoryId: choice, transferAccountId: null };
}

export const isTransferChoice = (choice: string | null) => fromChoice(choice).categoryId === TRANSFER_CATEGORY_ID;

interface CategoryOptionsInput {
  groups: CategoryGroup[];
  categories: Category[];
  transferAccounts?: Account[] | undefined;
}

interface Named {
  readonly value: string;
  readonly label: string;
}

interface Grouped {
  readonly label: string;
  readonly title: string;
  readonly options: Named[];
}

export function categoryOptions({ groups, categories, transferAccounts = [] }: CategoryOptionsInput): (Named | Grouped)[] {
  return [
    { value: INCOME_CATEGORY_ID, label: 'Ready to Assign' },
    ...(transferAccounts.length > 0
      ? [
          {
            label: 'Transfer to or from',
            title: 'Transfer to or from',
            options: transferAccounts.map((account) => ({ value: `${TRANSFER_PREFIX}${account.id}`, label: `Transfer: ${account.name}` })),
          },
        ]
      : []),
    ...groups
      .map((group) => ({
        label: group.name,
        title: group.name,
        options: categories
          .filter((category) => category.groupId === group.id)
          .map((category) => ({ value: category.id, label: category.name })),
      }))
      .filter((group) => group.options.length > 0),
  ];
}

export const SPLIT_OPTION = '__split__';

export const NONE_OPTION = '__none__';

interface ChoiceFollowers {
  readonly onChange: (categoryId: string | null) => void;
  readonly onSplit: (() => void) | undefined;
}

export function followChoice(choice: string | undefined, { onChange, onSplit }: ChoiceFollowers) {
  if (choice === SPLIT_OPTION) {
    onSplit?.();
  } else {
    onChange(choice === undefined || choice === NONE_OPTION ? null : choice);
  }
}
