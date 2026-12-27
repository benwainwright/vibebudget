import { useKeptFocus } from './useKeptFocus.ts';
import { usePageTitle } from './usePageTitle.ts';
import { useStartAtTop } from './useStartAtTop.ts';
import { useTitleFocus } from './useTitleFocus.ts';

export function usePageArrival(pathname: string) {
  useKeptFocus();
  useStartAtTop(pathname);
  usePageTitle(pathname);
  useTitleFocus(pathname);
}
