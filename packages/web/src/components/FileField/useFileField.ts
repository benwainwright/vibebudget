import { useRef } from 'react';

export function useFileField() {
  const input = useRef<HTMLInputElement>(null);
  const open = () => {
    input.current?.click();
  };
  return { input, open };
}
