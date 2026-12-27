import { act, renderHook } from '@testing-library/react';
import { App as AntApp } from 'antd';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { keptPages } from '#src/offline/kept-pages.ts';
import { SIGNED_OUT_EVENT, tokenStore } from '#src/api/token-store.ts';
import { useSession } from '#src/app/AppRoutes/useSession.ts';
import { useSessionEvents } from '#src/app/AppRoutes/useSessionEvents.ts';
import { useMoved } from '#src/app/Moved/useMoved.ts';
import { useOldAutoBudgetPage } from '#src/app/OldAutoBudgetPage/useOldAutoBudgetPage.ts';
import { useProviders } from '#src/app/Providers/useProviders.ts';
import { useNotificationHolder } from '#src/notify/NotificationHolder/useNotificationHolder.ts';
import { notifySuccess } from '#src/notify/notify.ts';
import { runHook } from '#test/support/run-hook.tsx';

const announce = (event: Event) => {
  act(() => {
    dispatchEvent(event);
  });
};

const Notified = ({ children }: { readonly children: ReactNode }) => <AntApp>{children}</AntApp>;

describe('useSession', () => {
  it('starts signed in when a token is kept', () => {
    expect(runHook(useSession).current().signedIn).toBe(false);
    tokenStore.set('mine');
    expect(runHook(useSession).current().signedIn).toBe(true);
  });

  it('forgets everything on signing out', async () => {
    tokenStore.set('mine');
    await keptPages.setItem('cache', '{}');
    const session = runHook(useSession);
    session.queryClient.setQueryData(['accounts'], []);
    await session.act(({ signOut }) => {
      signOut();
    });
    expect(session.current().signedIn).toBe(false);
    expect(session.queryClient.getQueryData(['accounts'])).toBeUndefined();
    expect([tokenStore.get(), await keptPages.getItem('cache')]).toEqual([null, null]);
  });

  it('follows another tab as it signs in', () => {
    const session = runHook(useSession);
    tokenStore.set('theirs');
    announce(new StorageEvent('storage', { key: 'budget.token' }));
    expect(session.current().signedIn).toBe(true);
  });
});

describe('useSessionEvents', () => {
  it('tells signing in from signing out, and stops listening when it goes', () => {
    const onSignedIn = vi.fn();
    const onSignedOut = vi.fn();
    const { unmount } = renderHook(() => {
      useSessionEvents({ onSignedIn, onSignedOut });
    });
    announce(new StorageEvent('storage', { key: 'something.else' }));
    expect(onSignedOut).not.toHaveBeenCalled();
    announce(new StorageEvent('storage', { key: 'budget.token' }));
    announce(new Event(SIGNED_OUT_EVENT));
    expect(onSignedOut).toHaveBeenCalledTimes(2);
    tokenStore.set('theirs');
    announce(new StorageEvent('storage', { key: 'budget.token' }));
    expect(onSignedIn).toHaveBeenCalledOnce();
    unmount();
    announce(new Event(SIGNED_OUT_EVENT));
    expect(onSignedOut).toHaveBeenCalledTimes(2);
  });
});

describe('useMoved', () => {
  it('keeps what follows the old address', () => {
    expect(runHook(useMoved, { path: '/rules?search=tea#top' }).current()).toEqual({
      search: '?search=tea',
      hash: '#top',
    });
  });
});

describe('useOldAutoBudgetPage', () => {
  it('shows only auto budget, keeping the run asked for', () => {
    const { parameters } = runHook(useOldAutoBudgetPage, { path: '/auto-budget?run=r1' }).current();
    expect(parameters.toString()).toBe('run=r1&show=auto');
  });
});

describe('useProviders', () => {
  it('keeps the same client from one render to the next', () => {
    const { result, rerender } = renderHook(useProviders);
    const { client } = result.current;
    rerender();
    expect(result.current.client).toBe(client);
  });
});

describe('useNotificationHolder', () => {
  it('lets code outside React show a notification', async () => {
    renderHook(useNotificationHolder, { wrapper: Notified });
    act(() => {
      notifySuccess('Saved it');
    });
    await vi.waitFor(() => {
      expect(document.body).toHaveTextContent('Saved it');
    });
  });
});
