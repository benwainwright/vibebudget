import { useEffect } from 'react';
import { useAccounts } from '#src/queries/use-queries.ts';
import { APP_NAME, pageTitle } from './page-title.ts';

export function usePageTitle(pathname: string) {
  const title = pageTitle(pathname, useAccounts().data ?? []);
  useEffect(() => {
    document.title = title;
    return () => {
      document.title = APP_NAME;
    };
  }, [title]);
}
