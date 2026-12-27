import type { ReactNode } from 'react';
import { useOnceRestored } from './useOnceRestored.ts';

export function OnceRestored({ children }: { readonly children: ReactNode }) {
  const { isRestoring } = useOnceRestored();
  return isRestoring ? null : children;
}
