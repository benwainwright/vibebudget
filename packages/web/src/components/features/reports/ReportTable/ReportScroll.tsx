import type { ReactNode } from 'react';
import { PageTable } from '#src/components/core/PageTable/PageTable.tsx';
import { useNewestInView } from './useNewestInView.ts';

interface ReportScrollProperties {
  readonly months: readonly string[];
  readonly label?: string;
  readonly children: ReactNode;
}

export function ReportScroll({ months, label = 'Spending table', children }: ReportScrollProperties) {
  const within = useNewestInView(months);
  return (
    <div ref={within}>
      <PageTable label={label}>{children}</PageTable>
    </div>
  );
}
