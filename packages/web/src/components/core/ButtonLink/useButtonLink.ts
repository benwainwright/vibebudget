import type { MouseEvent } from 'react';
import { useHref, useNavigate } from 'react-router';

const isPlainPress = ({ button, metaKey, ctrlKey, shiftKey, altKey }: MouseEvent) =>
  button === 0 && !metaKey && !ctrlKey && !shiftKey && !altKey;

export function useButtonLink(to: string) {
  const navigate = useNavigate();
  return {
    href: useHref(to),
    onClick: (event: MouseEvent) => {
      if (!isPlainPress(event)) {
        return;
      }
      event.preventDefault();
      void navigate(to);
    },
  };
}
