import { useCategories } from '#src/queries/use-queries.ts';

export function useIsSpendable(pot: string) {
  const { data } = useCategories();
  return data !== undefined && [...data.groups, ...data.categories].every(({ potId }) => potId !== pot);
}
