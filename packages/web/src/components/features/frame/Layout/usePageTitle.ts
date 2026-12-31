import { useEffect } from 'react';
import { useAccounts } from '#src/queries/use-queries.ts';
import { APP_NAME, describePageTitle } from './page-title.ts';

export function usePageTitle(pathname: string) {
  const title = describePageTitle(pathname, useAccounts().data ?? []);
  useEffect(() => {
    document.title = title;
    return () => {
      document.title = APP_NAME;
    };
  }, [title]);
}
