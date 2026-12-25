import { type ReactNode, useContext, useRef, useEffect } from 'react';
import { Settled } from '../SlideIn/useSettled.ts';

export function FocusOnceOpen({ children }: { children: ReactNode }) {
  const isSettled = useContext(Settled);
  const field = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isSettled) field.current?.querySelector('input')?.focus({ preventScroll: true });
  }, [isSettled]);
  return <div ref={field}>{children}</div>;
}
