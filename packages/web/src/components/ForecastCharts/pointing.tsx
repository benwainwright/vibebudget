import type { ReactNode } from 'react';
import type { TooltipContentProps } from 'recharts';

export const pointing =
  <Row,>(render: (row: Row) => ReactNode) =>
  ({ active, payload }: Pick<TooltipContentProps, 'active' | 'payload'>) => {
    const row = payload[0]?.payload as Row | undefined;
    return active && row ? render(row) : null;
  };
