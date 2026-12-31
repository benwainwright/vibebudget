import type { HTMLAttributes } from 'react';

type RowAttributes = HTMLAttributes<HTMLElement> & { 'data-testid': string };

export const rowTestId =
  <Value>(id: (record: Value) => string) =>
  (record: Value): RowAttributes => ({ 'data-testid': id(record) });
