import type { Account } from '@budget/core';
import { potPath } from '#src/lib/pot-path.ts';
import { SETTINGS, USERS } from '#src/pages/settings/sections.tsx';
import { isPageAt } from './is-page-at.ts';
import { PAGES } from './menu-pages.tsx';

export const APP_NAME = 'Budget';

const UNLISTED = [
  { to: '/scheduled/coming-up', label: 'Coming up' },
  { to: '/settings/accounts/link', label: 'Link Monzo' },
  { to: '/bank/callback', label: 'Link Monzo' },
  { to: '/connect', label: 'Connect a program' },
];

const NAMED = [...UNLISTED, ...SETTINGS, USERS, ...PAGES];

const potName = (pathname: string, accounts: readonly Account[]) =>
  accounts.find(({ pot }) => pot !== null && pathname === potPath(pot))?.name;

export function pageTitle(pathname: string, accounts: readonly Account[]): string {
  const label =
    NAMED.find((page) => isPageAt(page.to, pathname))?.label ??
    potName(pathname, accounts) ??
    APP_NAME;
  return label === APP_NAME ? APP_NAME : `${label} · ${APP_NAME}`;
}
