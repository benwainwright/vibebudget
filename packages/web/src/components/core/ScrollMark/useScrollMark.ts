import { useEffect, useState } from 'react';

const SHOWN_FOR_MS = 900;
const WHOLE = 100;

const formatPercent = (share: number) => `${String(share * WHOLE)}%`;

function findPlaceInPage() {
  const { scrollHeight, clientHeight, scrollTop } = document.documentElement;
  const hidden = scrollHeight - clientHeight;
  return hidden > 0 ? { top: formatPercent(scrollTop / hidden), height: formatPercent(clientHeight / scrollHeight) } : undefined;
}

export function useScrollMark() {
  const [place, setPlace] = useState<ReturnType<typeof findPlaceInPage>>();
  const [isScrolling, setIsScrolling] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = () => {
      clearTimeout(timer);
      setPlace(findPlaceInPage());
      setIsScrolling(true);
      timer = setTimeout(() => {
        setIsScrolling(false);
      }, SHOWN_FOR_MS);
    };
    document.addEventListener('scroll', show, { passive: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener('scroll', show);
    };
  }, []);
  return { place, isScrolling };
}
