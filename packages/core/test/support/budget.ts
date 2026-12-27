import type { BudgetInput, Category, CategoryGroup } from '#src/index.ts';

export const groups: CategoryGroup[] = [
  { id: 'g-bills', name: 'Bills', sortOrder: 1, potId: null },
  { id: 'g-fun', name: 'Fun', sortOrder: 2, potId: null },
  { id: 'g-alpha', name: 'Alpha', sortOrder: 2, potId: null },
];

export const categories: Category[] = [
  { id: 'rent', groupId: 'g-bills', name: 'Rent', sortOrder: 1, hidden: false, potId: null },
  { id: 'power', groupId: 'g-bills', name: 'Power', sortOrder: 2, hidden: false, potId: null },
  { id: 'water', groupId: 'g-bills', name: 'Water', sortOrder: 2, hidden: true, potId: null },
  { id: 'games', groupId: 'g-fun', name: 'Games', sortOrder: 1, hidden: false, potId: null },
];

export function input(overrides: Partial<BudgetInput> = {}): BudgetInput {
  return { groups, categories, assignments: [], transactions: [], targets: [], ...overrides };
}

export const spend = ({
  date,
  categoryId,
  amount,
}: {
  date: string;
  categoryId: string | null;
  amount: number;
}) => ({
  date,
  amount: -amount,
  categoryId,
});
