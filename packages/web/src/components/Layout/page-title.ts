import { SETTINGS, USERS } from '#src/pages/settings/sections.tsx';
import { isPageAt } from './is-page-at.ts';
import { PAGES } from './menu-pages.tsx';

export const APP_NAME = 'Budget';

const NAMED = [...SETTINGS, USERS, ...PAGES];

export function pageTitle(pathname: string): string {
  const label = NAMED.find((page) => isPageAt(page.to, pathname))?.label ?? APP_NAME;
  return label === APP_NAME ? APP_NAME : `${label} · ${APP_NAME}`;
}
