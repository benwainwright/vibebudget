import { findLoadError } from '#src/lib/find-load-error.ts';
import { useReportActivity } from '#src/queries/use-queries.ts';
import { useDrawnRows } from '#src/components/core/MoreRows/useDrawnRows.ts';
import type { ActivityOf } from '#src/components/features/reports/ActivityPanel/ActivityPanel.tsx';

export function useActivity({ kind, from, to, title, categories }: ActivityOf) {
  const activity = useReportActivity({ kind, from, to, categoryIds: categories.map((category) => category.id) });
  const { data } = activity;
  const items = kind === 'spending' ? data?.map((item) => ({ ...item, amount: -item.amount })) : data;
  const { drawn, showMore } = useDrawnRows(`${kind} ${title}`);
  const sections = categories
    .map((category) => ({ ...category, items: (items ?? []).filter((item) => item.categoryId === category.id) }))
    .filter((section) => section.items.length > 0);
  const shown = new Set(sections.flatMap((section) => section.items).slice(0, drawn));
  return { error: findLoadError(activity), items, sections, shown, drawn, showMore };
}
