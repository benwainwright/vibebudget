import type { ReactNode } from 'react';
import { OnDark } from '#src/components/Layout/OnDark.tsx';

interface OnSidebarProperties {
  readonly children: ReactNode;
}

export function OnSidebar({ children }: OnSidebarProperties) {
  return (
    <OnDark>
      <div style={{ width: 260, padding: 8, background: '#001529', color: '#fff' }}>{children}</div>
    </OnDark>
  );
}
