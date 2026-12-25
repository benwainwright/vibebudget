import type { ReactNode } from 'react';
import type { TooltipContentProps } from 'recharts';

type Pointed = Pick<TooltipContentProps, 'active' | 'payload'>;

export const pointing =
  (render: (row: unknown) => ReactNode) =>
  ({ active, payload }: Pointed) => {
    const row: unknown = payload[0]?.payload;
    return active && row ? render(row) : null;
  };
