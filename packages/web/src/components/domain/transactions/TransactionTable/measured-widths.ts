import { isAnyOf, TRANSACTION_COLUMNS } from '@budget/core';
import type { ColumnWidths } from './column-widths.ts';

export function measuredWidths(handle: Element): ColumnWidths {
  const headings = [
    ...(handle.closest('tr')?.querySelectorAll<HTMLElement>('th[data-column]') ?? []),
  ];
  return Object.fromEntries(
    headings.flatMap((heading) => {
      const column = heading.dataset['column'];
      return isAnyOf(TRANSACTION_COLUMNS, column)
        ? [[column, heading.getBoundingClientRect().width]]
        : [];
    }),
  );
}
