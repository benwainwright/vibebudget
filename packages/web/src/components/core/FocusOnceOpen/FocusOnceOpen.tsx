import type { ReactNode } from 'react';

import { useFocusOnceOpen } from './useFocusOnceOpen.ts';

interface FocusOnceOpenProperties {
  readonly isWanted?: boolean;
  readonly children: ReactNode;
}

export function FocusOnceOpen({ isWanted = true, children }: FocusOnceOpenProperties) {
  const { field } = useFocusOnceOpen(isWanted);
  return <div ref={field}>{children}</div>;
}
