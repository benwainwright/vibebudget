import { memo, type ReactNode } from 'react';

export const KeptWhileClosing = memo(
  ({ children }: { open: boolean; children: ReactNode }) => children,
  (_item, next) => !next.open,
);
