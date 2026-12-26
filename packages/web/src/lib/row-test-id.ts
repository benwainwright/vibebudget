import type { HTMLAttributes } from 'react';

type RowAttributes = HTMLAttributes<HTMLElement> & { 'data-testid': string };

export const rowTestId =
  <T>(id: (record: T) => string) =>
  (record: T): RowAttributes => ({ 'data-testid': id(record) });
