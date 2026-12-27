import { type ReactNode } from 'react';

import { useFocusOnceOpen } from './useFocusOnceOpen.ts';

interface FocusOnceOpenProperties {
  readonly children: ReactNode;
}

export function FocusOnceOpen({ children }: FocusOnceOpenProperties) {
  const { field } = useFocusOnceOpen();
  return <div ref={field}>{children}</div>;
}
