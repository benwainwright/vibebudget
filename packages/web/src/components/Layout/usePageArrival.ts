import { usePageTitle } from './usePageTitle.ts';
import { useStartAtTop } from './useStartAtTop.ts';

export function usePageArrival(pathname: string) {
  useStartAtTop(pathname);
  usePageTitle(pathname);
}
