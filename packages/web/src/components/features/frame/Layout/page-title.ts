import type { Account } from '@budget/core';
import { getPotPath } from '#src/lib/pot-path.ts';
import { SETTINGS, USERS } from '#src/pages/settings/sections.tsx';
import { isPageAt } from './is-page-at.ts';
import { PAGES } from './menu-pages.ts';

export const APP_NAME = 'Budget';

const UNLISTED = [
  { to: '/scheduled/coming-up', label: 'Coming up' },
  { to: '/review', label: 'Monthly review' },
  { to: '/settings/accounts/link', label: 'Link Monzo' },
  { to: '/bank/callback', label: 'Link Monzo' },
  { to: '/connect', label: 'Connect an app' },
];

const NAMED = [...UNLISTED, ...SETTINGS, USERS, ...PAGES];

const findPotName = (pathname: string, accounts: readonly Account[]) =>
  accounts.find(({ pot }) => pot !== null && pathname === getPotPath(pot))?.name;

export function describePageTitle(pathname: string, accounts: readonly Account[]): string {
  const label = NAMED.find((page) => isPageAt(page.to, pathname))?.label ?? findPotName(pathname, accounts) ?? APP_NAME;
  return label === APP_NAME ? APP_NAME : `${label} · ${APP_NAME}`;
}
