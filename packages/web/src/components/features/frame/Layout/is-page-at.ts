export const isPageAt = (to: string, pathname: string) =>
  to === '/' ? pathname === '/' : pathname.startsWith(to);
