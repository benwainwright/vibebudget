import { isMonth } from '@budget/core';
import type { ReactNode } from 'react';
import { useParams } from 'react-router';
import { NotFoundPage } from '#src/pages/NotFoundPage.tsx';

interface OnlyAMonthProperties {
  readonly children: ReactNode;
}

export function OnlyAMonth({ children }: OnlyAMonthProperties) {
  const { month } = useParams();
  return month !== undefined && isMonth(month) ? children : <NotFoundPage />;
}
