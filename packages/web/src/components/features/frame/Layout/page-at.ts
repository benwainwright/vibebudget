import { isPageAt } from './is-page-at.ts';
import { PAGES } from './menu-pages.tsx';

export function pageAt(pathname: string) {
  const place = isPageAt('/scheduled', pathname) ? '/' : pathname;
  return PAGES.find(({ to }) => isPageAt(to, place));
}
