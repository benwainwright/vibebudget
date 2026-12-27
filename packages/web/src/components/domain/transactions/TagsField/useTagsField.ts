import { useTags } from '#src/queries/use-queries.ts';

export function useTagsField() {
  const known = useTags();
  return { options: (known.data ?? []).map((item) => ({ value: item.tag, label: item.tag })) };
}
