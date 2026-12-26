import type { Choice } from './useCategoryChoices.ts';

export function matching(choices: Choice[], search: string): Choice[] {
  const typed = search.trim().toLowerCase();
  return choices.filter(({ name, group }) => !typed || name.toLowerCase().includes(typed) || group.toLowerCase().includes(typed));
}
