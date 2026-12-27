import { useRef } from 'react';
import { useAnnounced } from '#src/notify/useAnnounced.ts';

export function useFileField(file: File | null) {
  const input = useRef<HTMLInputElement>(null);
  useAnnounced(file ? `Chosen: ${file.name}` : '');
  const open = () => {
    input.current?.click();
  };
  return { input, open };
}
