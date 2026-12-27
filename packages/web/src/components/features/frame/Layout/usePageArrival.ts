import { useKeptFocus } from './useKeptFocus.ts';
import { usePageTitle } from './usePageTitle.ts';
import { useStartAtTop } from './useStartAtTop.ts';
import { useTitleFocus } from './useTitleFocus.ts';

export function usePageArrival(pathname: string, shownPath: string) {
  useKeptFocus();
  useStartAtTop(pathname);
  usePageTitle(shownPath);
  useTitleFocus(pathname);
}
