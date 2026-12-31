import { render, screen } from '@testing-library/react';
import { QueryClient, useQuery } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'bun:test';
import { tokenStore } from '#src/api/token-store.ts';
import { createBrowserCache } from '#src/app/query-client.ts';
import { Providers } from '#src/app/Providers/Providers.tsx';
import { TRANSACTION_LISTS } from '#src/cache/transaction-lists.ts';
import { reloadAfresh } from '#src/lib/reload-afresh.ts';
import { findOldestShown, watchWhatIsHeard } from '#src/offline/heard.ts';
import { keptPages } from '#src/offline/kept-pages.ts';
import { goOffline, signInAs } from '#test/support/offline.ts';

const seen = vi.fn();

function Greeting({ from }: { readonly from: string }) {
  const { data = 'Nothing yet' } = useQuery({ queryKey: ['greeting'], queryFn: () => from });
  seen(data);
  return <p>{data}</p>;
}

const openApp = (from: string) =>
  render(
    <Providers env="test" persist={createBrowserCache('build-1')}>
      <Greeting from={from} />
    </Providers>,
  );

describe('what’s kept to show offline', () => {
  it('is only shown to the person it belongs to', async () => {
    signInAs('ben');
    await keptPages.setItem('cache', 'bens');
    signInAs('sam');
    expect(await keptPages.getItem('cache')).toBeNull();
    signInAs('ben');
    expect(await keptPages.getItem('cache')).toBe('bens');
    await keptPages.removeItem();
    expect(await keptPages.getItem('cache')).toBeNull();
  });

  it('isn’t kept once signed out', async () => {
    await keptPages.setItem('cache', 'nobodys');
    signInAs('');
    expect(await keptPages.getItem('cache')).toBeNull();
    tokenStore.clear();
  });

  it('never holds the app up', async () => {
    const stuck = vi.spyOn(IDBObjectStore.prototype, 'get').mockImplementation(() => ({}) as IDBRequest);
    expect(await keptPages.getItem('cache')).toBeNull();
    expect(stuck).toHaveBeenCalledOnce();
  });

  it('is dropped by reloading afresh', async () => {
    signInAs('ben');
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });
    await keptPages.setItem('cache', 'broken');
    await reloadAfresh();
    expect(await keptPages.getItem('cache')).toBeNull();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('leaves out searches and what failed, and clears the old copy', () => {
    localStorage.setItem('budget.cache', '{}');
    const { dehydrateOptions } = createBrowserCache('build-1');
    expect(localStorage.getItem('budget.cache')).toBeNull();
    const isKept = (queryKey: readonly unknown[], status = 'success') =>
      dehydrateOptions?.shouldDehydrateQuery?.({ queryKey, state: { status } } as never);
    expect(isKept(['accounts'])).toBe(true);
    expect(isKept(['accounts'], 'error')).toBe(false);
    expect(isKept([...TRANSACTION_LISTS, { accountId: 'acc-1' }])).toBe(true);
    expect(isKept([...TRANSACTION_LISTS, { query: 'payee = Cafe' }])).toBe(false);
    expect(dehydrateOptions?.shouldDehydrateMutation?.({} as never)).toBe(false);
  });

  it('comes back the next time the app is opened without a connection', async () => {
    signInAs('ben');
    const first = openApp('Heard online');
    await screen.findByText('Heard online');
    await vi.waitFor(async () => {
      expect(await keptPages.getItem('cache')).toContain('Heard online');
    });
    first.unmount();
    goOffline();
    seen.mockClear();
    openApp('Not reached');
    expect(await screen.findByText('Heard online')).toBeInTheDocument();
    expect(seen).not.toHaveBeenCalledWith('Nothing yet');
  });
});

describe('how old the figures are', () => {
  it('goes by when the server last gave them, not by changes made since', async () => {
    const queryClient = new QueryClient();
    const stop = watchWhatIsHeard(queryClient);
    vi.spyOn(Date, 'now').mockReturnValue(1000);
    await queryClient.query({ queryKey: ['accounts'], queryFn: () => [1] });
    await queryClient.query({ queryKey: ['dashboard'], queryFn: () => ({}) });
    vi.spyOn(Date, 'now').mockReturnValue(5000);
    queryClient.setQueryData(['accounts'], [2]);
    queryClient.setQueryData(['reports'], []);
    expect(findOldestShown(queryClient)).toBeNull();
    const unsubscribes = [['accounts'], ['reports'], ['rules']].map((queryKey) => {
      const query = queryClient.getQueryCache().find({ queryKey });
      return query && vi.spyOn(query, 'isActive').mockReturnValue(true);
    });
    expect(unsubscribes).toHaveLength(3);
    expect(findOldestShown(queryClient)).toBe(1000);
    queryClient.removeQueries({ queryKey: ['accounts'] });
    expect(findOldestShown(queryClient)).toBe(5000);
    stop();
  });
});
