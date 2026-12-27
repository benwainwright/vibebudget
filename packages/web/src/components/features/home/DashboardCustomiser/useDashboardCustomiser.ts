import { useCategories } from '#src/queries/use-queries.ts';

export function useDashboardCustomiser() {
  const categories = useCategories();
  const groups = (categories.data?.groups ?? []).toSorted(
    (first, second) => first.sortOrder - second.sortOrder,
  );
  const all = categories.data?.categories ?? [];
  const options = groups.map((group) => ({
    label: group.name,
    title: group.name,
    options: all
      .filter((category) => category.groupId === group.id)
      .toSorted((first, second) => first.sortOrder - second.sortOrder)
      .map((category) => ({ value: category.id, label: category.name })),
  }));
  return { options };
}
