import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'bun:test';
import { mockApi, renderApp } from '#test/support/harness.tsx';

const LOADING = '.ant-spin, .ant-skeleton';

const isLoading = () => document.querySelector(LOADING) !== null;

const neverAnswer = async () => await Promise.race<Response>([]);

const LOADS = [
  '/',
  '/budget',
  '/accounts',
  '/transactions',
  '/history',
  '/forecast',
  '/reports',
  '/scheduled/coming-up',
  '/review',
  '/settings/rules',
  '/settings/payees',
  '/settings/scheduled',
  '/settings/users',
  '/settings/account',
];

const SAYS_WHAT_WENT_WRONG = [
  '/budget',
  '/transactions',
  '/history',
  '/history?show=auto',
  '/forecast',
  '/reports',
  '/scheduled/coming-up',
  '/review',
  '/settings/users',
  '/settings/account',
  '/settings/pots',
  '/settings/auto-budget',
];

describe('a page waiting for the server', () => {
  it.each(LOADS)('shows that %s is loading', async (path) => {
    vi.stubGlobal('fetch', vi.fn(neverAnswer));
    renderApp(path);
    await waitFor(() => {
      expect(isLoading()).toBe(true);
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('a page the server can’t answer', () => {
  it.each(SAYS_WHAT_WENT_WRONG)('says so on %s and stops loading', async (path) => {
    mockApi({});
    renderApp(path);
    expect(await screen.findAllByRole('alert')).not.toHaveLength(0);
    await waitFor(() => {
      expect(isLoading()).toBe(false);
    });
  });
});
