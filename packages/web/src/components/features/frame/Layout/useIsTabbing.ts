import { useEffect, useState } from 'react';

const isPlainTab = ({ key, altKey, ctrlKey, metaKey }: KeyboardEvent) =>
  key === 'Tab' && !altKey && !ctrlKey && !metaKey;

export function useIsTabbing() {
  const [isTabbing, setIsTabbing] = useState(false);
  useEffect(() => {
    const listening = new AbortController();
    const { signal } = listening;
    const start = (event: KeyboardEvent) => {
      if (isPlainTab(event)) {
        setIsTabbing(true);
      }
    };
    const stop = () => {
      setIsTabbing(false);
    };
    addEventListener('keydown', start, { signal });
    addEventListener('keyup', start, { signal });
    addEventListener('pointerdown', stop, { signal });
    addEventListener('blur', stop, { signal });
    return () => {
      listening.abort();
    };
  }, []);
  return isTabbing;
}
