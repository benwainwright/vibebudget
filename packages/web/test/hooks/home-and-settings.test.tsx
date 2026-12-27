import { waitFor } from '@testing-library/react';
import { addDays, currentMonth, toIsoDate } from '@budget/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tokenStore } from '#src/api/token-store.ts';
import { useBalances } from '#src/pages/DashboardPage/Balances/useBalances.ts';
import { useBillsAtRisk } from '#src/pages/DashboardPage/BillsAtRisk/useBillsAtRisk.ts';
import { useBudgetSummary } from '#src/pages/DashboardPage/BudgetSummary/useBudgetSummary.ts';
import { useDashboardPage } from '#src/pages/DashboardPage/useDashboardPage.ts';
import { useForecastSummary } from '#src/pages/DashboardPage/ForecastSummary/useForecastSummary.ts';
import { useHomeHeader } from '#src/pages/DashboardPage/HomeHeader/useHomeHeader.ts';
import { useOverspent } from '#src/pages/DashboardPage/Overspent/useOverspent.ts';
import { usePossibleSchedules } from '#src/pages/DashboardPage/PossibleSchedules/usePossibleSchedules.ts';
import { useUpcomingCard } from '#src/pages/DashboardPage/UpcomingCard/useUpcomingCard.ts';
import { download } from '#src/pages/DataPage/export-file.ts';
import { useDataPage } from '#src/pages/DataPage/useDataPage.ts';
import { useHistoryPage } from '#src/pages/HistoryPage/useHistoryPage.ts';
import { useSeen } from '#src/pages/HistoryPage/useSeen.ts';
import { useLoginPage } from '#src/pages/LoginPage/useLoginPage.ts';
import { useAccountPage } from '#src/pages/settings/AccountPage/useAccountPage.ts';
import { useNameForm } from '#src/pages/settings/AccountPage/NameForm/useNameForm.ts';
import { usePasswordForm } from '#src/pages/settings/AccountPage/PasswordForm/usePasswordForm.ts';
import { useSettingsLayout } from '#src/pages/settings/SettingsLayout/useSettingsLayout.ts';
import { useAddUserForm } from '#src/pages/settings/UsersPage/AddUserForm/useAddUserForm.ts';
import { useResetPasswordForm } from '#src/pages/settings/UsersPage/ResetPasswordForm/useResetPasswordForm.ts';
import { useUsersPage } from '#src/pages/settings/UsersPage/useUsersPage.ts';
import { useSettingsGroups } from '#src/pages/settings/useSettingsGroups.ts';
import { budget } from '#test/support/budget-page.tsx';
import { account, onPhone } from '#test/support/harness.tsx';
import { runHook, submitted } from '#test/support/run-hook.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ok = { ok: true };
const THIS_MONTH = `GET /api/budget/${currentMonth()}`;

describe('useBalances', () => {
  it('splits what’s on the budget from the rest, without closed accounts and hidden pots', async () => {
    const hook = runHook(useBalances, {
      routes: {
        'GET /api/accounts': [
          account(),
          account({ id: 'a2', closed: true }),
          account({ id: 'a3', onBudget: false }),
          account({ id: 'a4', pot: { potId: 'p1' } }),
        ],
        'GET /api/pots/all': { accounts: [], hiddenPotIds: ['p1'] },
      },
    });
    expect(hook.current()).toMatchObject({ isLoading: true, sections: [] });
    await waitFor(() => {
      expect(
        hook.current().sections.map(({ title, accounts }) => [title, accounts.map(({ id }) => id)]),
      ).toEqual([
        ['On budget', ['acc-1']],
        ['Tracking', ['a3']],
      ]);
    });
  });
});

describe('useBillsAtRisk and useUpcomingCard', () => {
  it('share the dashboard', async () => {
    const dashboard = { billsAtRisk: [], upcoming: [{ name: 'Rent' }] };
    const hook = runHook(() => ({ ...useBillsAtRisk(), ...useUpcomingCard() }), {
      routes: { 'GET /api/dashboard': dashboard },
    });
    await waitFor(() => {
      expect(hook.current()).toEqual({
        dashboard,
        upcoming: dashboard.upcoming,
        hasFailed: false,
        isLoading: false,
      });
    });
    expect(hook.api.requests).toHaveLength(1);
  });
});

describe('useBudgetSummary', () => {
  it('gives the chosen categories in the order chosen, if they’re still there', async () => {
    const hook = runHook(() => useBudgetSummary(['power', 'gone', 'rent']), {
      routes: { [THIS_MONTH]: budget() },
    });
    expect(hook.current()).toMatchObject({ isLoading: true, lines: [] });
    await waitFor(() => {
      expect(hook.current().lines.map(({ name }) => name)).toEqual(['Power', 'Rent']);
    });
  });
});

describe('useOverspent', () => {
  it('lists the categories below zero', async () => {
    const hook = runHook(useOverspent, { routes: { [THIS_MONTH]: budget() } });
    expect(hook.current().over).toEqual([]);
    await waitFor(() => {
      expect(hook.current().over.map(({ name }) => name)).toEqual(['Power']);
    });
  });
});

describe('useForecastSummary', () => {
  it('looks a year ahead', async () => {
    const hook = runHook(useForecastSummary, {
      routes: { 'GET /api/reports/forecast': { days: [] } },
    });
    await waitFor(() => {
      expect(hook.current().data).toEqual({ days: [] });
    });
    expect(hook.api.requests[0]?.query.get('months')).toBe('12');
  });
});

describe('useHomeHeader', () => {
  it('opens the form, and knows a wide screen', async () => {
    const hook = runHook(useHomeHeader);
    expect(hook.current().isWide).toBe(true);
    await hook.act(({ addTransaction }) => {
      addTransaction();
    });
    expect(hook.address()).toBe('/add');
    onPhone();
    expect(runHook(useHomeHeader).current().isWide).toBe(false);
  });
});

describe('usePossibleSchedules', () => {
  it('leaves out ones not seen for a fortnight', async () => {
    const today = toIsoDate(new Date());
    const suggestions = [
      { key: 'new', lastDate: addDays(today, -14) },
      { key: 'old', lastDate: addDays(today, -15) },
    ];
    const hook = runHook(usePossibleSchedules, {
      routes: { 'GET /api/recurring/suggestions': suggestions },
    });
    await waitFor(() => {
      expect(hook.current().recent.map(({ key }) => key)).toEqual(['new']);
    });
  });
});

describe('useDashboardPage', () => {
  it('shows every card until they’re customised', async () => {
    const hook = runHook(useDashboardPage, { routes: { 'PUT /api/settings/dashboard': ok } });
    expect(hook.current()).toMatchObject({
      customising: false,
      layout: { hidden: [], categories: [] },
    });
    await hook.act(({ startCustomising }) => {
      startCustomising();
    });
    expect(hook.current().customising).toBe(true);
    const next = { ...hook.current().layout, categories: ['rent'] };
    await hook.act(({ saveLayout, stopCustomising }) => {
      saveLayout(next);
      stopCustomising();
    });
    expect(hook.api.bodies('PUT', '/api/settings/dashboard')).toEqual([next]);
    expect(hook.current()).toMatchObject({ customising: false, layout: next });
  });
});

describe('useDataPage', () => {
  it('saves everything to a dated file', async () => {
    const save = vi.spyOn(download, 'save').mockImplementation(() => undefined);
    const data = { exportedAt: '2026-12-14T10:00:00Z', tables: { transactions: [1, 2] } };
    const hook = runHook(useDataPage, { routes: { 'GET /api/export': data } });
    await hook.act(({ exportData }) => exportData.mutateAsync());
    expect(save).toHaveBeenCalledWith(JSON.stringify(data), 'budget-2026-12-14.json');
    expect(document.body).toHaveTextContent('Exported 2 transactions');
  });

  it('forgets the file once it’s imported', async () => {
    const hook = runHook(useDataPage, {
      routes: { 'POST /api/import': { transactions: 3, accounts: 1 } },
    });
    const file = new File(['{}'], 'budget.json', { type: 'application/json' });
    await hook.act(({ setFile }) => {
      setFile(file);
    });
    await hook.act(({ importData }) => importData.mutateAsync(file));
    expect(hook.current()).toMatchObject({ file: null, imports: 1 });
    expect(document.body).toHaveTextContent('Imported 3 transactions in 1 accounts');
  });
});

const entry = (id: string) => ({
  id,
  at: '2026-12-14T12:00:00Z',
  kind: 'auto',
  run: { status: 'done' },
});

describe('useHistoryPage', () => {
  const routes = {
    'GET /api/history': { entries: [entry('r2'), entry('r1')], next: null },
    'GET /api/budget/auto/runs': { runs: [], unseen: 0 },
  };

  it('opens the newest run when only runs are shown, and remembers what’s opened', async () => {
    const hook = runHook(useHistoryPage, { path: '/history?show=auto', routes });
    await waitFor(() => {
      expect(hook.current().isOpen('r2')).toBe(true);
    });
    await hook.act(({ toggle }) => {
      toggle('r2');
    });
    await hook.act(({ toggle }) => {
      toggle('r1');
    });
    expect(['r1', 'r2'].map((id) => hook.current().isOpen(id))).toEqual([true, false]);
  });

  it('keeps what’s shown in the address', async () => {
    const hook = runHook(useHistoryPage, { path: '/history?show=nonsense', routes });
    expect(hook.current().show).toBe('all');
    await hook.act(({ choose }) => {
      choose('auto');
    });
    expect(hook.address()).toBe('/history?show=auto');
    await hook.act(({ choose }) => {
      choose('all');
    });
    expect(hook.address()).toBe('/history');
  });
});

describe('useSeen', () => {
  const runs = [
    { id: 'r2', status: 'running', startedAt: 'later', trigger: { kind: 'income' } },
    { id: 'r1', status: 'done', startedAt: 'earlier', trigger: { kind: 'income' } },
  ];
  const seeing = (isListed: boolean) =>
    runHook(
      () => {
        useSeen(isListed);
      },
      {
        routes: {
          'GET /api/budget/auto/runs': { runs, unseen: 1 },
          'POST /api/budget/auto/runs/seen': ok,
        },
      },
    );

  it('marks the newest finished run seen, only where runs are listed', async () => {
    const listed = seeing(true);
    await waitFor(() => {
      expect(listed.api.bodies('POST', '/api/budget/auto/runs/seen')[0]).toEqual({
        startedAt: 'earlier',
      });
    });
    const elsewhere = seeing(false);
    await waitFor(() => {
      expect(elsewhere.queryClient.getQueryData(['auto-budget-runs'])).toBeDefined();
    });
    expect(elsewhere.api.sent('POST', '/api/budget/auto/runs/seen')).toHaveLength(0);
  });
});

const signingIn = async (reply: unknown) => {
  const onSignedIn = vi.fn();
  const hook = runHook(() => useLoginPage({ onSignedIn }), {
    routes: { 'POST /api/auth/login': reply },
  });
  await hook.act(({ setName, setPassword }) => {
    setName('someone');
    setPassword('a password');
  });
  await hook.act(({ submit }) => {
    submit(submitted());
  });
  return { hook, onSignedIn };
};

describe('useLoginPage', () => {
  it('keeps the token', async () => {
    const { hook, onSignedIn } = await signingIn({ token: 'a token' });
    expect(hook.api.bodies('POST', '/api/auth/login')).toEqual([
      { name: 'someone', password: 'a password' },
    ]);
    expect(onSignedIn).toHaveBeenCalledOnce();
    expect(tokenStore.get()).toBe('a token');
  });

  it('says why it was refused, and can be tried again', async () => {
    const { hook, onSignedIn } = await signingIn({
      status: 401,
      body: { error: 'Wrong password' },
    });
    expect(hook.current()).toMatchObject({ error: 'Wrong password', busy: false });
    expect(onSignedIn).not.toHaveBeenCalled();
  });
});

const me = {
  id: 'u1',
  name: 'someone',
  isAdmin: true,
  ownMonzoClient: true,
  createdAt: '2026-12-01T00:00:00Z',
};

describe('useAccountPage', () => {
  it('knows who’s signed in', async () => {
    const hook = runHook(useAccountPage, { routes: { 'GET /api/me': me } });
    await waitFor(() => {
      expect(hook.current().me.data).toEqual(me);
    });
  });
});

describe('useNameForm', () => {
  it('shows the name as it was saved', async () => {
    const hook = runHook(() => useNameForm({ me }), {
      routes: { 'PATCH /api/me': { ...me, name: 'tidied' } },
    });
    await hook.act(({ submit }) => {
      submit(submitted());
    });
    await waitFor(() => {
      expect(hook.current().name).toBe('tidied');
    });
    expect(document.body).toHaveTextContent('You sign in as tidied now');
  });
});

describe('usePasswordForm', () => {
  it('keeps the new token and clears the form', async () => {
    const hook = runHook(usePasswordForm, {
      routes: { 'POST /api/me/password': { token: 'new token' } },
    });
    await hook.act(({ setCurrent, setPassword }) => {
      setCurrent('old one');
      setPassword('a new password');
    });
    await hook.act(({ submit }) => {
      submit(submitted());
    });
    await waitFor(() => {
      expect(tokenStore.get()).toBe('new token');
    });
    expect(hook.current()).toMatchObject({ current: '', password: '' });
    expect(hook.api.bodies('POST', '/api/me/password')).toEqual([
      { current: 'old one', password: 'a new password' },
    ]);
  });
});

describe('useSettingsGroups', () => {
  it('has users only for an admin', async () => {
    const hook = runHook(useSettingsGroups, { routes: { 'GET /api/me': me } });
    const names = () =>
      hook.current().flatMap(({ sections }) => sections.map(({ label }) => label));
    expect(names()).not.toContain('Users');
    await waitFor(() => {
      expect(names()).toContain('Users');
    });
  });
});

describe('useSettingsLayout', () => {
  it('sorts the sections into groups', () => {
    const { groups, isNarrow } = runHook(useSettingsLayout).current();
    expect(groups.map(({ name, sections }) => [name, sections.map(({ label }) => label)])).toEqual([
      ['Money', ['Accounts', 'Scheduled', 'Monzo pots']],
      [
        'Automation',
        ['Rules', 'Payees', 'Auto budget', 'Notifications', 'Access from other programs'],
      ],
      ['Account', ['Import and export', 'Your account']],
    ]);
    expect(isNarrow).toBe(false);
  });
});

describe('useAddUserForm', () => {
  it('adds someone who can then sign in', async () => {
    const onDone = vi.fn();
    const hook = runHook(() => useAddUserForm({ onDone }), {
      routes: { 'POST /api/users': { id: 'u2', name: 'friend' } },
    });
    await hook.act(({ setName, setPassword }) => {
      setName('friend');
      setPassword('a password');
    });
    await hook.act(({ submit }) => {
      submit(submitted());
    });
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(hook.api.bodies('POST', '/api/users')).toEqual([
      { name: 'friend', password: 'a password' },
    ]);
  });
});

describe('useResetPasswordForm', () => {
  it('gives that user a new password', async () => {
    const onDone = vi.fn();
    const hook = runHook(
      () => useResetPasswordForm({ user: { id: 'u2', name: 'friend' }, onDone } as never),
      {
        routes: { 'POST /api/users/u2/password': ok },
      },
    );
    await hook.act(({ setPassword }) => {
      setPassword('another one');
    });
    await hook.act(({ submit }) => {
      submit(submitted());
    });
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(hook.api.bodies('POST', '/api/users/u2/password')).toEqual([
      { password: 'another one' },
    ]);
  });
});

describe('useUsersPage', () => {
  it('asks before removing someone', async () => {
    const friend = { id: 'u2', name: 'friend' } as never;
    const hook = runHook(useUsersPage, {
      routes: { 'GET /api/users': [friend], 'DELETE /api/users/u2': ok },
    });
    await hook.act(({ setAsked }) => {
      setAsked({ about: friend, to: 'remove' });
    });
    expect(hook.current().asked).toMatchObject({ to: 'remove' });
    await hook.act(({ remove, close }) => {
      close();
      return remove.mutateAsync(friend);
    });
    expect(hook.current().asked).toBeNull();
    expect(hook.api.sent('DELETE', '/api/users/u2')).toHaveLength(1);
  });
});
