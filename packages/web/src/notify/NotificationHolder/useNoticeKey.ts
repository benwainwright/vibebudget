import { useEffect } from 'react';
import { NOTICE, NOTICE_KEY } from '#src/notify/notice-place.ts';

function goToNotice(event: KeyboardEvent) {
  if (event.key !== NOTICE_KEY) {
    return;
  }
  event.preventDefault();
  document.querySelector<HTMLElement>(`${NOTICE} button:not(${NOTICE}-close)`)?.focus();
}

export function useNoticeKey() {
  useEffect(() => {
    document.addEventListener('keydown', goToNotice);
    return () => {
      document.removeEventListener('keydown', goToNotice);
    };
  }, []);
}
