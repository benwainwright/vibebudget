import { QueryClient } from '@tanstack/react-query';
import { notices } from '../src/notify.ts';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { Providers } from '../src/App.tsx';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { POT_CONFIRM_MS, POT_SYNC_DELAY_MS, queries, schedulePotSync } from '../src/queries.ts';
import { choose, clearSelect, mockApi, placeholderOf, renderApp } from './harness.tsx';

const groups = [
  { id: 'g1', name: 'Bills', sortOrder: 1, potId: 'pot-bills' },
  { id: 'g2', name: 'Fun', sortOrder: 2, potId: null },
];
const cat = (id: string, groupId: string, name: string, potId: string | null = null) => ({
  id,
  groupId,
  name,
  sortOrder: 1,
  hidden: false,
  potId,
});
const categories = [cat('rent', 'g1', 'Rent'), cat('holiday', 'g2', 'Holiday', 'pot-holiday'), cat('games', 'g2', 'Games')];
const pots = [
  { id: 'pot-bills', name: 'Bills pot', balance: 15000 },
  { id: 'pot-holiday', name: 'Holiday', balance: 0 },
  { id: 'pot-later', name: 'Later', balance: 0 },
];
const settings = { accountId: 'acc-1', laterPotId: null, enabled: false, rolloverDays: 0, autoBudgetOnIncome: false, keepInAccount: 10000 };
const status = (overrides: Record<string, unknown> = {}) => ({
  settings,
  accounts: [{ id: 'acc-1', name: 'Monzo Current Account' }],
  pots,
  plan: {
    month: '2026-12',
    pots: [],
    transfers: [
      { potId: 'pot-bills', name: 'Bills pot', amount: -5000 },
      { potId: 'pot-holiday', name: 'Holiday', amount: 10000 },
    ],
    missing: ['pot-gone'],
    heldBack: 0,
  },
  error: null,
  recent: [
    { id: 'r1', potId: 'pot-holiday', amount: 2000, dedupeId: 'a', status: 'done', error: null, createdAt: '2026-12-14T10:00:00Z' },
    { id: 'r2', potId: 'pot-gone', amount: -300, dedupeId: 'b', status: 'failed', error: 'Locked', createdAt: '2026-12-14T09:00:00Z' },
    { id: 'r3', potId: 'pot-bills', amount: -300, dedupeId: 'c', status: 'failed', error: null, createdAt: '2026-12-14T08:00:00Z' },
    {
      id: 'r4',
      potId: 'pot-bills',
      amount: -500,
      dedupeId: 'd',
      status: 'done',
      error: null,
      createdAt: '2026-12-13T08:00:00Z',
    },
  ],
  ...overrides,
});

function setup(potStatus: unknown, extra: Record<string, unknown> = {}) {
  return mockApi({ 'GET /api/accounts': [], 'GET /api/categories': { groups, categories }, 'GET /api/pots': potStatus, ...extra });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('keeping pots when the bank can’t be reached', () => {
  it('keeps the pots from last time instead of showing none', async () => {
    const replies = [
      status(),
      // Saying there are none all of a sudden: still the pots, and the plan, from last time.
      status({ pots: [], plan: { pots: [], transfers: [] } }),
      status({ pots: [], plan: null, error: 'Monzo timed out' }),
      status({ pots: [], plan: null, error: 'Still down' }),
      // Another account, which really has none.
      status({ settings: { ...settings, accountId: 'acc-2' }, pots: [], plan: null }),
    ];
    const groupsReplies = [
      {
        accounts: [
          { accountId: 'acc-1', accountName: 'Monzo', pots, error: null },
          { accountId: 'acc-2', accountName: 'Joint', pots: [], error: null },
        ],
        hiddenPotIds: [],
      },
      {
        accounts: [
          { accountId: 'acc-1', accountName: 'Monzo', pots: [], error: 'Monzo timed out' },
          { accountId: 'acc-2', accountName: 'Joint', pots: [], error: 'Down' },
        ],
        hiddenPotIds: [],
      },
      {
        accounts: [{ accountId: 'acc-1', accountName: 'Monzo', pots: [], error: null }],
        hiddenPotIds: [],
      },
    ];
    mockApi({ 'GET /api/pots': () => replies.shift(), 'GET /api/pots/all': () => groupsReplies.shift() });
    const queryClient = new QueryClient();
    const fresh = () => queryClient.fetchQuery({ ...queries.pots(), staleTime: 0 });
    expect((await fresh()).pots).toEqual(pots);
    expect(await fresh()).toMatchObject({ pots, plan: status().plan, error: null });
    const kept = await fresh();
    expect(kept).toMatchObject({ pots, error: 'Monzo timed out' });
    expect((await fresh()).pots).toEqual(pots);
    expect((await fresh()).pots).toEqual([]);
    // Not looked at again just because the window gets focus.
    expect(queries.pots()).toMatchObject({ refetchOnWindowFocus: false });

    const list = () => queryClient.fetchQuery({ ...queries.potList(), staleTime: 0 });
    await list();
    expect((await list()).accounts.map((group) => [group.pots.length, group.error])).toEqual([
      [3, 'Monzo timed out'],
      [0, 'Down'],
    ]);
    expect((await list()).accounts.map((group) => [group.pots.length, group.error])).toEqual([[3, null]]);
  });

  it('keeps them through an update to the app, which starts its cache afresh', async () => {
    localStorage.clear();
    const replies = [status(), status({ pots: [], plan: null, error: 'Monzo timed out' })];
    const lists = [
      { accounts: [{ accountId: 'acc-1', accountName: 'Monzo', pots, error: null }], hiddenPotIds: [] },
      { accounts: [{ accountId: 'acc-1', accountName: 'Monzo', pots: [], error: 'Monzo timed out' }], hiddenPotIds: [] },
    ];
    mockApi({ 'GET /api/pots': () => replies.shift(), 'GET /api/pots/all': () => lists.shift() });
    await new QueryClient().fetchQuery(queries.pots());
    await new QueryClient().fetchQuery(queries.potList());
    // The next version of the app, with nothing cached.
    expect((await new QueryClient().fetchQuery(queries.pots())).pots).toEqual(pots);
    expect((await new QueryClient().fetchQuery(queries.potList())).accounts[0]?.pots).toEqual(pots);
    localStorage.clear();
  });
});

// Before the tests below: their edits leave real 10 second timers behind, which could go off in the middle of these.
describe('syncing pots after budget changes', () => {
  const enabled = (on: boolean) => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(queries.pots().queryKey, status({ settings: { ...settings, enabled: on } }) as never);
    return queryClient;
  };

  it('waits for changes to stop, shows the moves, then syncs once, and only when switched on', async () => {
    vi.useFakeTimers();
    const show = vi.spyOn(notices, 'show');
    let switchedOn = false;
    const api = mockApi({
      'POST /api/pots/sync': { live: true, plan: null, made: [] },
      'GET /api/pots': () => status({ settings: { ...settings, enabled: switchedOn } }),
    });
    // Asks the server, as the pots may not have been read yet.
    schedulePotSync(new QueryClient());
    await vi.advanceTimersByTimeAsync(POT_SYNC_DELAY_MS + POT_CONFIRM_MS);
    expect(api.sent('GET', '/api/pots')).toHaveLength(1);
    expect(api.sent('POST', '/api/pots/sync')).toHaveLength(0);

    switchedOn = true;
    const on = enabled(true);
    schedulePotSync(on);
    await vi.advanceTimersByTimeAsync(POT_SYNC_DELAY_MS - 1);
    schedulePotSync(on);
    await vi.advanceTimersByTimeAsync(POT_SYNC_DELAY_MS - 1);
    expect(api.sent('GET', '/api/pots')).toHaveLength(1);

    // A write still on its way holds the sync back until it finishes.
    let finish = () => {};
    const pending = on
      .getMutationCache()
      .build(on, { mutationFn: () => new Promise<void>((resolve) => (finish = resolve)) })
      .execute(undefined);
    await vi.advanceTimersByTimeAsync(1);
    expect(api.sent('GET', '/api/pots')).toHaveLength(1);
    finish();
    await pending;
    await vi.advanceTimersByTimeAsync(POT_SYNC_DELAY_MS);
    // Fresh pot status is read and the moves are shown before any money moves.
    expect(api.sent('GET', '/api/pots')).toHaveLength(2);
    expect(show).toHaveBeenCalledTimes(1);
    expect(api.sent('POST', '/api/pots/sync')).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(POT_CONFIRM_MS);
    expect(api.sent('POST', '/api/pots/sync')).toHaveLength(1);
    show.mockRestore();
  });

  it('brings in what’s been paid from the pots before working out the moves, refreshing what that changed', async () => {
    vi.useFakeTimers();
    let imported = 1;
    const api = mockApi({
      'POST /api/pots/payments': () => ({ imported }),
      'GET /api/pots': () => status({ settings: { ...settings, enabled: false } }),
    });
    const on = enabled(true);
    on.setQueryData(['accounts'], []);
    const stale = () => on.getQueryState(['accounts'])?.isInvalidated;
    schedulePotSync(on);
    await vi.advanceTimersByTimeAsync(POT_SYNC_DELAY_MS);
    expect(api.sent('POST', '/api/pots/payments')).toHaveLength(1);
    expect(stale()).toBe(true);

    imported = 0;
    on.setQueryData(['accounts'], []);
    schedulePotSync(on);
    await vi.advanceTimersByTimeAsync(POT_SYNC_DELAY_MS);
    expect(api.sent('POST', '/api/pots/payments')).toHaveLength(2);
    expect(stale()).toBe(false);
  });

  it('moves nothing when the pots can’t be read', async () => {
    vi.useFakeTimers();
    const api = mockApi({
      'POST /api/pots/sync': { live: true, plan: null, made: [] },
      'GET /api/pots': { status: 500, body: { error: 'Down' } },
    });
    schedulePotSync(enabled(true));
    await vi.advanceTimersByTimeAsync(POT_SYNC_DELAY_MS + POT_CONFIRM_MS);
    expect(api.sent('GET', '/api/pots').length).toBeGreaterThan(0);
    expect(api.sent('POST', '/api/pots/sync')).toHaveLength(0);
  });

  it('makes no moves when there are none, and lets the moves be stopped', async () => {
    vi.useFakeTimers();
    const show = vi.spyOn(notices, 'show');
    let reply = status({ settings: { ...settings, enabled: true }, plan: { ...status().plan, transfers: [] } });
    const api = mockApi({ 'POST /api/pots/sync': { live: true, plan: null, made: [] }, 'GET /api/pots': () => reply });
    const on = enabled(true);
    schedulePotSync(on);
    await vi.advanceTimersByTimeAsync(POT_SYNC_DELAY_MS + POT_CONFIRM_MS);
    expect(api.sent('GET', '/api/pots')).toHaveLength(1);
    expect(show).not.toHaveBeenCalled();

    reply = status({ settings: { ...settings, enabled: true } });
    schedulePotSync(on);
    await vi.advanceTimersByTimeAsync(POT_SYNC_DELAY_MS);
    expect(show).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
    const message = show.mock.calls[0]![0].description as ReactElement;
    const user = userEvent.setup();
    render(<Providers env="test">{message}</Providers>);
    expect(screen.getByText('£50.00 out of Bills pot, £100.00 into Holiday')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Don’t move' }));
    expect(await screen.findByText(/Pots left as they are/)).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(api.sent('POST', '/api/pots/sync')).toHaveLength(0);
    show.mockRestore();
  });

  /** The notice of moves about to be made, on screen in the app, with its 15 seconds under way. */
  async function noticeOnScreen() {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = setup(status({ settings: { ...settings, enabled: true } }), {
      'POST /api/pots/sync': { live: true, plan: null, made: [{ potId: 'pot-holiday', status: 'done' }] },
    });
    renderApp('/settings/pots');
    await screen.findByTestId('pots');
    schedulePotSync(enabled(true));
    await vi.advanceTimersByTimeAsync(POT_SYNC_DELAY_MS);
    const notice = (await screen.findByText('Moving money between pots in 15 seconds')).closest<HTMLElement>('[role="alert"]')!;
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    return { user, notice, synced: () => api.sent('POST', '/api/pots/sync').length };
  }

  it('makes the moves straight away when asked, and only once', async () => {
    const { notice, synced } = await noticeOnScreen();
    const cancel = within(notice).getByRole('button', { name: 'Don’t move' });
    const move = within(notice).getByRole('button', { name: 'Move now' });
    // Too late to stop them, though the button is still there while the notice fades.
    act(() => {
      move.click();
      cancel.click();
    });
    expect(await screen.findByText('Moved money between 1 pot')).toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(POT_CONFIRM_MS);
    expect(synced()).toBe(1);
    expect(screen.queryByText(/Pots left as they are/)).not.toBeInTheDocument();
  }, 20_000);

  it('still makes the moves when the time is up after the notice is closed', async () => {
    const { user, notice, synced } = await noticeOnScreen();
    await user.click(within(notice).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByText('Moving money between pots in 15 seconds')).not.toBeInTheDocument());
    expect(synced()).toBe(0);
    await vi.advanceTimersByTimeAsync(POT_CONFIRM_MS);
    expect(synced()).toBe(1);
  }, 20_000);
});

describe('the Monzo pots settings', () => {
  it('asks for a Monzo account when there is none', async () => {
    setup(status({ settings: { ...settings, accountId: null }, accounts: [], pots: [], plan: null, recent: [] }));
    renderApp('/settings/pots');
    expect(await screen.findByText('Link a Monzo account to keep its pots in step with your budget.')).toBeInTheDocument();
  });

  it('says when pots could not be read, or there are none', async () => {
    setup(status({ pots: [], plan: null, error: 'Monzo request failed with status 403', recent: [] }));
    const { unmount } = renderApp('/settings/pots');
    expect(await screen.findByText('Couldn’t read your pots from Monzo')).toBeInTheDocument();
    expect(screen.getByText('Monzo request failed with status 403')).toBeInTheDocument();
    unmount();

    setup(status({ pots: [], plan: null, recent: [], accounts: [{ id: 'acc-9', name: 'Joint' }] }));
    renderApp('/settings/pots');
    expect(await screen.findByText('Monzo didn’t return any pots for this account.')).toBeInTheDocument();
  });

  it('shows the pot status error', async () => {
    setup({ status: 500, body: { error: 'Database down' } });
    renderApp('/settings/pots');
    expect(await screen.findByText('Database down')).toBeInTheDocument();
  });

  it('previews transfers, and shows history', async () => {
    setup(status());
    renderApp('/settings/pots');
    const panel = await screen.findByTestId('pots');
    expect(within(panel).getByText('Preview only')).toBeInTheDocument();
    const plan = within(panel).getByTestId('pot-plan');
    expect(plan).toHaveTextContent('Transfers the app would make');
    expect(plan).toHaveTextContent('£50.00 out of Bills pot');
    expect(plan).toHaveTextContent('£100.00 into Holiday');
    expect(within(panel).getByText(/A pot that is chosen here no longer exist/)).toBeInTheDocument();
    const history = within(panel).getByTestId('pot-history');
    expect(history).toHaveTextContent('£20.00 into Holiday');
    expect(history).toHaveTextContent('£3.00 out of a deleted pot');
    expect(within(history).getAllByText('Failed')).toHaveLength(2);
    expect(within(panel).queryByRole('button', { name: 'Sync pots now' })).not.toBeInTheDocument();
  });

  it('saves settings', async () => {
    let saved = { ...settings };
    const api = setup(undefined, {
      'GET /api/pots': () =>
        status({
          settings: saved,
          accounts: [
            { id: 'acc-1', name: 'Monzo Current Account' },
            { id: 'acc-2', name: 'Monzo Joint Account' },
          ],
          error: 'Monzo is having a moment',
          plan: { month: '2026-12', pots: [], transfers: [], missing: ['gone-1', 'gone-2'] },
          recent: [],
        }),
      'PATCH /api/pots/settings': (request: { body: Record<string, unknown> }) => {
        saved = { ...saved, ...request.body };
        return saved;
      },
    });
    const { user } = renderApp('/settings/pots');
    const panel = await screen.findByTestId('pots');
    expect(within(panel).getByText('Monzo is having a moment')).toBeInTheDocument();
    expect(within(panel).getByTestId('pot-plan')).toHaveTextContent('Your pots match your budget.');
    expect(within(panel).getByText(/2 pots that are chosen here/)).toBeInTheDocument();
    expect(within(panel).queryByTestId('pot-history')).not.toBeInTheDocument();

    await choose(user, panel, 'Account', 'Monzo Joint Account');
    await choose(user, panel, 'Pot for later months', 'Later');
    const days = within(panel).getByLabelText('Move next month’s money this many days early');
    await user.clear(days);
    await user.type(days, '3');
    await user.click(within(panel).getByLabelText(/Move money between pots/));
    await user.click(within(panel).getByLabelText(/^Auto budget by itself/));
    await waitFor(() =>
      expect(api.sent('PATCH', '/api/pots/settings').map((request) => request.body)).toEqual([
        { accountId: 'acc-2' },
        { laterPotId: 'pot-later' },
        { rolloverDays: 3 },
        { enabled: true },
        { autoBudgetOnIncome: true },
      ]),
    );
    expect(await within(panel).findByText('Moving money')).toBeInTheDocument();
    expect(within(panel).getByTestId('pot-plan')).toHaveTextContent('Your pots match your budget.');
  }, 20_000);

  it('keeps money in the account, and says what stays out of the pots', async () => {
    const api = setup(status({ plan: { ...status().plan, heldBack: 2500 } }), {
      'PATCH /api/pots/settings': (request: { body: Record<string, unknown> }) => ({ ...settings, ...request.body }),
    });
    const { user } = renderApp('/settings/pots');
    const panel = await screen.findByTestId('pots');
    expect(within(panel).getByText('£25.00 stays out of the pots, to keep £100.00 in the account.')).toBeInTheDocument();
    const keep = within(panel).getByLabelText('Always keep this much outside the pots');
    await user.clear(keep);
    await user.type(keep, '50');
    await user.tab();
    await waitFor(() => expect(api.sent('PATCH', '/api/pots/settings').at(-1)?.body).toEqual({ keepInAccount: 5000 }));
  }, 20_000);

  it('saves an amount’s digits one at a time, in order, so what’s left is what you typed', async () => {
    const finishers: (() => void)[] = [];
    const api = setup(status(), {
      'PATCH /api/pots/settings': (request: { body: Record<string, unknown> }) =>
        new Promise((resolve) => finishers.push(() => resolve({ ...settings, ...request.body }))),
    });
    const sent = () => api.sent('PATCH', '/api/pots/settings').map((request) => request.body);
    const { user } = renderApp('/settings/pots');
    const keep = within(await screen.findByTestId('pots')).getByLabelText('Always keep this much outside the pots');
    await user.clear(keep);
    await user.type(keep, '50');
    await waitFor(() => expect(finishers).toHaveLength(1));
    expect(sent()).toEqual([{ keepInAccount: 500 }]);
    finishers[0]!();
    await waitFor(() => expect(sent()).toEqual([{ keepInAccount: 500 }, { keepInAccount: 5000 }]));
    await waitFor(() => expect(finishers).toHaveLength(2));
    finishers[1]!();
  }, 20_000);

  it('leaves a minimum in a pot, says what it keeps there, and lets the minimum be changed', async () => {
    const plan = {
      ...status().plan,
      pots: [
        { potId: 'pot-holiday', name: 'Holiday', balance: 30000, target: 0, sources: ['Holiday'], minimum: 20000, keptByMinimum: 20000 },
        { potId: 'pot-bills', name: 'Bills pot', balance: 15000, target: 15000, sources: ['Rent'], minimum: 0, keptByMinimum: 0 },
      ],
    };
    const api = setup(status({ settings: { ...settings, potMinimums: { 'pot-holiday': 20000 } }, plan }), {
      'PATCH /api/pots/settings': (request: { body: Record<string, unknown> }) => ({ ...settings, ...request.body }),
    });
    const { user } = renderApp('/settings/pots');
    const panel = await screen.findByTestId('pots');
    expect(within(panel).getByText('£200.00 stays in Holiday, to keep its £200.00 minimum.')).toBeInTheDocument();
    const minimum = within(panel).getByLabelText('Minimum in Bills pot');
    await user.clear(minimum);
    await user.type(minimum, '50');
    await user.tab();
    await waitFor(() =>
      expect(api.sent('PATCH', '/api/pots/settings').at(-1)?.body).toEqual({ potMinimums: { 'pot-holiday': 20000, 'pot-bills': 5000 } }),
    );
  }, 20_000);

  it('syncs pots on request and reports what happened', async () => {
    const replies: unknown[] = [
      {
        live: true,
        plan: null,
        made: [
          { potId: 'pot-holiday', status: 'done' },
          { potId: 'pot-bills', status: 'done' },
        ],
      },
      { live: true, plan: null, made: [{ potId: 'pot-holiday', status: 'done' }] },
      {
        live: true,
        plan: { ...status().plan, pots: [{ potId: 'pot-holiday', name: 'Holiday', balance: 0, target: 10000, sources: [] }] },
        made: [{ potId: 'pot-holiday', status: 'failed', error: 'Insufficient funds' }],
      },
      { live: true, plan: null, made: [{ potId: 'pot-x', status: 'failed', error: 'Locked' }] },
      { live: true, busy: true, plan: null, made: [] },
      { live: true, plan: null, made: [] },
      { status: 502, body: { error: 'Monzo is down' } },
    ];
    const api = setup(status({ settings: { ...settings, enabled: true } }), { 'POST /api/pots/sync': () => replies.shift() });
    const { user } = renderApp('/settings/pots');
    const panel = await screen.findByTestId('pots');
    expect(within(panel).getByTestId('pot-plan')).toHaveTextContent('Transfers waiting to be made');
    const button = within(panel).getByRole('button', { name: 'Sync pots now' });
    for (const message of [
      'Moved money between 2 pots',
      'Moved money between 1 pot',
      'Couldn’t move money for Holiday: Insufficient funds',
      'Couldn’t move money for a pot: Locked',
      'Another pot sync is still moving money. Try again in a minute.',
    ]) {
      await user.click(button);
      expect(await screen.findByText(message)).toBeInTheDocument();
    }
    await user.click(button);
    await waitFor(() => expect(api.sent('POST', '/api/pots/sync')).toHaveLength(6));
    await user.click(button);
    expect(await screen.findByText('Monzo is down')).toBeInTheDocument();
  }, 20_000);
});

describe('choosing pots on the Categories page', () => {
  it('has no pickers when there is no Monzo account', async () => {
    setup(status({ settings: { ...settings, accountId: null }, accounts: [], pots: [], plan: null, recent: [] }));
    renderApp('/settings/categories');
    expect(await screen.findByTestId('group-Bills')).toBeInTheDocument();
    expect(screen.queryByLabelText('Pot for Bills')).not.toBeInTheDocument();
  });

  it('says in the pickers when pots could not be read, or there are none', async () => {
    setup(status({ pots: [], plan: null, error: 'Monzo request failed with status 403', recent: [] }));
    const { unmount } = renderApp('/settings/categories');
    const picker = await screen.findByLabelText('Pot for Bills', { selector: 'input' });
    expect(placeholderOf(picker)).toBe('Couldn’t load pots');
    expect(picker).toBeDisabled();
    unmount();

    setup(status({ pots: [], plan: null, recent: [] }));
    renderApp('/settings/categories');
    expect(placeholderOf(await screen.findByLabelText('Pot for Rent', { selector: 'input' }))).toBe('No pots found');
  });

  it('links pots to groups and categories', async () => {
    const api = setup(status(), {
      'PATCH /api/groups/g2': (request: { body: unknown }) => ({ ...groups[1], ...(request.body as object) }),
      'PATCH /api/categories/holiday': (request: { body: unknown }) => ({ ...categories[1], ...(request.body as object) }),
    });
    const { user } = renderApp('/settings/categories');
    // A category without a pot of its own uses its group's.
    expect(placeholderOf(await screen.findByLabelText('Pot for Rent', { selector: 'input' }))).toBe('Bills pot (group’s pot)');
    expect(placeholderOf(screen.getByLabelText('Pot for Games', { selector: 'input' }))).toBe('No pot');
    await choose(user, screen.getByTestId('group-Fun'), 'Pot for Fun', 'Later');
    await waitFor(() => expect(api.sent('PATCH', '/api/groups/g2')[0]?.body).toEqual({ potId: 'pot-later' }));
    await choose(user, screen.getByTestId('category-Holiday'), 'Pot for Holiday', 'Bills pot');
    await waitFor(() => expect(api.sent('PATCH', '/api/categories/holiday')[0]?.body).toEqual({ potId: 'pot-bills' }));
    await clearSelect(user, screen.getByLabelText('Pot for Holiday', { selector: 'input' }));
    await waitFor(() => expect(api.sent('PATCH', '/api/categories/holiday')[1]?.body).toEqual({ potId: null }));
  }, 20_000);

  it('says on a category what its pot’s minimum keeps there', async () => {
    const plan = {
      ...status().plan,
      pots: [
        { potId: 'pot-holiday', name: 'Holiday', balance: 30000, target: 0, sources: ['Holiday'], minimum: 20000, keptByMinimum: 20000 },
        { potId: 'pot-bills', name: 'Bills pot', balance: 15000, target: 15000, sources: ['Rent'], minimum: 0, keptByMinimum: 0 },
      ],
    };
    setup(status({ plan }));
    renderApp('/settings/categories');
    // On the category whose pot it is, and not on the group with a pot that keeps nothing back.
    expect(await screen.findAllByText('£200.00 held by minimum')).toHaveLength(1);
  });
});
