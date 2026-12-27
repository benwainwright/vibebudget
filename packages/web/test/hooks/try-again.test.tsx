import { useQuery } from '@tanstack/react-query';
import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useTryAgain } from '#src/components/core/LoadFailed/useTryAgain.ts';
import { queries } from '#src/queries/queries.ts';
import { account } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

const useAll = () => ({
  accounts: useQuery(queries.accounts()),
  rules: useQuery(queries.rules()),
  again: useTryAgain(),
});

describe('useTryAgain', () => {
  it('asks again only for what couldn’t be loaded', async () => {
    const replies = [{ status: 500, body: 'Internal Server Error' }, [account()]];
    const hook = runHook(useAll, {
      routes: { 'GET /api/accounts': () => replies.shift(), 'GET /api/rules': [] },
    });
    await waitFor(() => {
      expect(hook.current().accounts.isError).toBe(true);
    });
    expect(hook.current().again.isTrying).toBe(false);
    await hook.act(({ again }) => {
      again.tryAgain();
    });
    await waitFor(() => {
      expect(hook.current().accounts.data).toHaveLength(1);
    });
    expect(hook.api.sent('GET', '/api/accounts')).toHaveLength(2);
    expect(hook.api.sent('GET', '/api/rules')).toHaveLength(1);
  });
});
