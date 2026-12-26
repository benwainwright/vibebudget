import { useEffect } from 'react';
import { APP_NAME, pageTitle } from './page-title.ts';

export function usePageTitle(pathname: string) {
  const title = pageTitle(pathname);
  useEffect(() => {
    document.title = title;
    return () => {
      document.title = APP_NAME;
    };
  }, [title]);
}
