import { useEffect, useState } from 'react';

const SHOWN_FOR_MS = 900;
const WHOLE = 100;

const percent = (share: number) => `${String(share * WHOLE)}%`;

function placeInPage() {
  const { scrollHeight, clientHeight, scrollTop } = document.documentElement;
  const hidden = scrollHeight - clientHeight;
  return hidden > 0 ? { top: percent(scrollTop / hidden), height: percent(clientHeight / scrollHeight) } : undefined;
}

export function useScrollMark() {
  const [place, setPlace] = useState<ReturnType<typeof placeInPage>>();
  const [isScrolling, setIsScrolling] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = () => {
      clearTimeout(timer);
      setPlace(placeInPage());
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
