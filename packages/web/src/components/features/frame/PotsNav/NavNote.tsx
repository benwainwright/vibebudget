import type { ReactNode } from 'react';
import { Muted } from '#src/components/core/Muted.tsx';

interface NavNoteProperties {
  readonly children: ReactNode;
}

export function NavNote({ children }: NavNoteProperties) {
  return (
    <div style={{ padding: '0 12px' }}>
      <Muted small>{children}</Muted>
    </div>
  );
}
