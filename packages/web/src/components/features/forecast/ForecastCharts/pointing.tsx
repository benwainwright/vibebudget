import type { ReactNode } from 'react';
import type { TooltipContentProps } from 'recharts';

type Pointed = Pick<TooltipContentProps, 'active' | 'payload'>;

export const createPointing =
  <Row,>(rows: readonly Row[], render: (row: Row) => ReactNode) =>
  ({ active, payload }: Pointed) => {
    const row = rows.find((each) => each === payload[0]?.payload);
    return active && row !== undefined ? render(row) : null;
  };
