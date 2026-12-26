import { waitFor } from '@testing-library/react';
import type { Account } from '@budget/core';
import { describe, expect, it, vi } from 'vitest';
import { useAccountActions } from '#src/pages/AccountsPage/AccountActions/useAccountActions.ts';
import { useAccountChanges } from '#src/pages/AccountsPage/AccountActions/useAccountChanges.ts';
import { useAccountsPage } from '#src/pages/AccountsPage/useAccountsPage.ts';
import { useAddAccountForm } from '#src/pages/AccountsPage/AddAccountForm/useAddAccountForm.ts';
import { useCreateAccount } from '#src/pages/AccountsPage/AddAccountForm/useCreateAccount.ts';
import { useBalanceCheck } from '#src/pages/AccountsPage/BalanceCheck/useBalanceCheck.ts';
import { useEditAccountForm } from '#src/pages/AccountsPage/EditAccountForm/useEditAccountForm.ts';
import { useStatementForm } from '#src/pages/AccountsPage/StatementForm/useStatementForm.ts';
import { useWebhookStatusLine } from '#src/pages/AccountsPage/WebhookStatusLine/useWebhookStatusLine.ts';
import { useBankCallbackPage } from '#src/pages/BankCallbackPage/useBankCallbackPage.ts';
import { useLinkBankPage } from '#src/pages/LinkBankPage/useLinkBankPage.ts';
import { account } from '#test/support/harness.tsx';
import { runHook, submitted } from '#test/support/run-hook.tsx';

const ok = { ok: true };
const current = account() as Account;
const other = account({ id: 'a2', name: 'Savings' });
const PATH = '/api/accounts/acc-1';
const listed = ({ queryClient }: Pick<ReturnType<typeof runHook>, 'queryClient'>) => queryClient.getQueryData<Account[]>(['accounts']);

describe('useAccountActions', () => {
  it('hides straight away, and asks before anything else', async () => {
    const hook = runHook(() => useAccountActions({ account: current }), { routes: { [`PATCH ${PATH}`]: ok } });
    hook.queryClient.setQueryData(['accounts'], [current]);
    await hook.act(({ choose }) => {
      choose('delete');
    });
    expect(hook.current().confirming).toBe('delete');
    expect(hook.api.requests).toEqual([]);
    await hook.act(({ choose }) => {
      choose('hide');
    });
    expect(hook.api.bodies('PATCH', PATH)).toEqual([{ hidden: true }]);
  });
});

describe('useAccountChanges', () => {
  it('shows hiding, unlinking and deleting on that account alone', async () => {
    const hook = runHook(() => useAccountChanges(current), {
      routes: { [`PATCH ${PATH}`]: ok, [`POST ${PATH}/unlink`]: ok, [`DELETE ${PATH}`]: ok },
    });
    hook.queryClient.setQueryData(['accounts'], [account({ bank: { status: 'active' } }), other]);
    await hook.act(({ hide }) => hide.mutateAsync({ hidden: true }));
    expect(listed(hook)).toMatchObject([{ hidden: true, bank: { status: 'active' } }, { hidden: false }]);
    await hook.act(({ unlink }) => unlink.mutateAsync());
    expect(listed(hook)).toMatchObject([{ bank: null }, {}]);
    await hook.act(({ remove }) => remove.mutateAsync());
    expect(listed(hook)).toEqual([other]);
  });
});

describe('useAddAccountForm', () => {
  it('refuses a balance that isn’t a number, then adds the account', async () => {
    const onDone = vi.fn();
    const hook = runHook(() => useAddAccountForm({ onDone, preset: { name: 'Cash', type: 'cash' } }), {
      routes: { 'POST /api/accounts': ok },
    });
    hook.queryClient.setQueryData(['accounts'], []);
    await hook.act(({ setBalance }) => {
      setBalance('lots');
    });
    await hook.act(({ submit }) => {
      submit(submitted());
    });
    expect(onDone).not.toHaveBeenCalled();
    await hook.act(({ setBalance }) => {
      setBalance('12.50');
    });
    await hook.act(({ submit }) => {
      submit(submitted());
    });
    expect(onDone).toHaveBeenCalledOnce();
    expect(hook.api.bodies('POST', '/api/accounts')).toEqual([{ name: 'Cash', type: 'cash', startingBalance: 1250, onBudget: true }]);
  });
});

describe('useCreateAccount', () => {
  it('lists the new account before it’s saved', async () => {
    const hook = runHook(useCreateAccount, { routes: { 'POST /api/accounts': ok } });
    hook.queryClient.setQueryData(['accounts'], [current]);
    await hook.act(({ mutateAsync }) => mutateAsync({ name: 'Cash', type: 'cash', startingBalance: 500, onBudget: true }));
    expect(listed(hook)).toMatchObject([{ name: 'Current' }, { name: 'Cash', balance: 500, bank: null }]);
  });
});

describe('useBalanceCheck', () => {
  it('takes the bank’s balance', async () => {
    const hook = runHook(() => useBalanceCheck({ account: { ...current, bankBalance: 9000 } }), {
      routes: { [`POST ${PATH}/reconcile`]: ok },
    });
    hook.queryClient.setQueryData(['accounts'], [current, other]);
    await hook.act(({ mutateAsync }) => mutateAsync('acc-1'));
    expect(listed(hook)).toMatchObject([{ balance: 9000 }, { balance: 10_000 }]);
  });
});

describe('useEditAccountForm', () => {
  it('needs a name, and tidies it', async () => {
    const onDone = vi.fn();
    const hook = runHook(() => useEditAccountForm({ account: current, onDone }), { routes: { [`PATCH ${PATH}`]: ok } });
    hook.queryClient.setQueryData(['accounts'], [current, other]);
    for (const name of [' ', ' Joint ']) {
      await hook.act(({ setName }) => {
        setName(name);
      });
      await hook.act(({ submit }) => {
        submit(submitted());
      });
    }
    expect(onDone).toHaveBeenCalledOnce();
    expect(hook.api.bodies('PATCH', PATH)).toEqual([{ name: 'Joint', type: 'current', onBudget: true, closed: false }]);
    expect(listed(hook)).toMatchObject([{ name: 'Joint' }, { name: 'Savings' }]);
  });
});

describe('useStatementForm', () => {
  it('sends the file, saying whether to match pot moves', async () => {
    const hook = runHook(() => useStatementForm({ account: current }), { routes: { [`POST ${PATH}/statement`]: { added: 1 } } });
    await hook.act(({ setPotMoves }) => {
      setPotMoves(false);
    });
    await hook.act(({ fill }) => fill.mutateAsync(new File(['Date,Amount'], 'statement.csv', { type: 'text/csv' })));
    expect(hook.api.requests[0]?.query.get('potMoves')).toBe('false');
    await waitFor(() => {
      expect(hook.current().fill.data).toEqual({ added: 1 });
    });
  });
});

describe('useWebhookStatusLine', () => {
  it('finds the status of its own account', async () => {
    const hook = runHook(() => useWebhookStatusLine({ accountId: 'acc-1' }), {
      routes: { 'GET /api/bank/webhooks': [{ accountId: 'a2' }, { accountId: 'acc-1', live: true }] },
    });
    await waitFor(() => {
      expect(hook.current().status).toEqual({ accountId: 'acc-1', live: true });
    });
  });
});

describe('useAccountsPage', () => {
  it('knows when a link has run out, and opens and closes the forms', async () => {
    const hook = runHook(useAccountsPage, { routes: { 'GET /api/accounts': [current, account({ bank: { status: 'expired' } })] } });
    expect(hook.current().isExpired).toBe(false);
    await waitFor(() => {
      expect(hook.current().isExpired).toBe(true);
    });
    await hook.act(({ setAdding }) => {
      setAdding('cash');
    });
    expect(hook.current().adding).toBe('cash');
    await hook.act(({ close }) => {
      close();
    });
    expect(hook.current().adding).toBeNull();
  });

  it.each([
    { enabled: true, ownMonzoClient: null, isLinkable: true, isServerWithoutMonzo: false },
    { enabled: false, ownMonzoClient: null, isLinkable: false, isServerWithoutMonzo: true },
    { enabled: false, ownMonzoClient: false, isLinkable: true, isServerWithoutMonzo: false },
    { enabled: true, ownMonzoClient: true, isLinkable: true, isServerWithoutMonzo: false },
  ])('lets people link Monzo unless the server needs setting up: %o', async ({ enabled, ownMonzoClient, ...expected }) => {
    const hook = runHook(useAccountsPage, { routes: { 'GET /api/bank/status': { enabled }, 'GET /api/me': { ownMonzoClient } } });
    expect(hook.current()).toMatchObject({ isLinkable: false, isServerWithoutMonzo: false });
    await waitFor(() => {
      expect(hook.current()).toMatchObject(expected);
    });
  });
});

describe('useBankCallbackPage', () => {
  const COMPLETE = 'POST /api/bank/links/link-1/complete';
  const returning = (search: string, reply: unknown = {}) =>
    runHook(useBankCallbackPage, { path: `/bank/callback?${search}`, routes: { [COMPLETE]: reply } });

  it('finishes the link once', async () => {
    const hook = returning('state=link-1&code=abc', { accountIds: ['a1', 'a2'] });
    expect(hook.current().state).toEqual({ status: 'working' });
    await waitFor(() => {
      expect(hook.current().state).toEqual({ status: 'done', count: 2 });
    });
    expect(hook.api.bodies('POST', '/api/bank/links/link-1/complete')).toEqual([{ code: 'abc' }]);
  });

  it.each([
    {
      reply: { status: 409, body: { error: 'Open Monzo', code: 'approval_pending' } },
      state: { status: 'approve', message: 'Open Monzo' },
    },
    { reply: { status: 500, body: { error: 'Broken' } }, state: { status: 'failed', message: 'Broken' } },
  ])('says when it’s $state.status', async ({ reply, state }) => {
    const hook = returning('state=link-1', reply);
    await waitFor(() => {
      expect(hook.current().state).toEqual(state);
    });
  });

  it.each([
    { search: '', message: 'Monzo did not send a reference back.' },
    { search: 'error=denied', message: 'Monzo refused access (denied).' },
    { search: 'state=link-1&error=denied&error_description=No thanks', message: 'No thanks' },
  ])('goes no further with “$search”', ({ search, message }) => {
    const hook = returning(search);
    expect(hook.current().state).toEqual({ status: 'failed', message });
    expect(hook.api.requests).toEqual([]);
  });
});

describe('useLinkBankPage', () => {
  it.each([true, false])('asks for a Monzo client only without one: %s', async (ownMonzoClient) => {
    const hook = runHook(useLinkBankPage, { routes: { 'GET /api/me': { ownMonzoClient }, 'GET /api/bank/status': {} } });
    await waitFor(() => {
      expect(hook.current().isLoading).toBe(false);
    });
    expect(hook.current().isNeedsMonzoClient).toBe(!ownMonzoClient);
  });
});
