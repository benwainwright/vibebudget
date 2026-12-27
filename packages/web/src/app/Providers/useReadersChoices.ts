import { useEffect, useState } from 'react';
import { followTextSize } from '#src/lib/text-scale.ts';
import { useIsMedia } from '#src/lib/useIsMedia.ts';

export function useReadersChoices() {
  const [textScale, setTextScale] = useState(followTextSize);
  const isStill = useIsMedia('(prefers-reduced-motion: reduce)');
  useEffect(() => {
    const follow = () => {
      setTextScale(followTextSize());
    };
    document.addEventListener('visibilitychange', follow);
    return () => {
      document.removeEventListener('visibilitychange', follow);
    };
  }, []);
  return { textScale, isStill };
}
