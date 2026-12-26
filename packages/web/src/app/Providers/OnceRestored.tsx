import { useIsRestoring } from '@tanstack/react-query';
import type { ReactNode } from 'react';

export function OnceRestored({ children }: { readonly children: ReactNode }) {
  const isRestoring = useIsRestoring();
  return isRestoring ? null : children;
}
