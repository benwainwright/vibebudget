import type { HTMLAttributes } from 'react';

export const rowTestId =
  <T>(id: (record: T) => string) =>
  (record: T) =>
    ({ 'data-testid': id(record) }) as HTMLAttributes<HTMLElement>;
