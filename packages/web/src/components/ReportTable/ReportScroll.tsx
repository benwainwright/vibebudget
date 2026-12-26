import type { ReactNode } from 'react';
import { useNewestInView } from './useNewestInView.ts';

interface ReportScrollProperties {
  readonly months: readonly string[];
  readonly children: ReactNode;
}

export function ReportScroll({ months, children }: ReportScrollProperties) {
  const wrap = useNewestInView(months);
  return (
    <div ref={wrap} className="app-table-wrap">
      {children}
    </div>
  );
}
