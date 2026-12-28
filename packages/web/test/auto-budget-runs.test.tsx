import { cellsIn } from '#test/support/finding.ts';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { emptyBudget, mockApi, renderApp } from './support/harness.tsx';

const rule = (overrides: Record<string, unknown> = {}) => ({
  kind: 'monthly',
  mode: 'add',
  amount: 30_000,
  dueDate: null,
  repeat: true,
  every: 1,
  unit: 'month',
  ...overrides,
});

const payroll = { kind: 'income', via: 'webhook', income: [{ date: '2026-12-14', payee: 'ACME Payroll', amount: 250_000 }] };

const run = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  trigger: payroll,
  status: 'done',
  startedAt: '2026-12-14T12:00:00.000Z',
  finishedAt: '2026-12-14T12:00:01.000Z',
  outcome: {
    available: 250_000,
    assigned: 50_000,
    left: 200_000,
    periods: [{ start: '2026-12-14', end: '2027-01-13', month: '2026-12' }],
    steps: [],
    pots: null,
  },
  error: null,
  ...overrides,
});

function setUp(runs: unknown, more: Record<string, unknown> = {}) {
  const list = (runs as { runs?: { id: string; startedAt: string }[] }).runs;
  const entries = list?.map((record) => ({ id: record.id, at: record.startedAt, kind: 'auto', run: record }));
  return mockApi({
    'GET /api/history': entries ? { entries, next: null } : runs,
    'GET /api/accounts': [],
    'GET /api/budget/2026-12': emptyBudget('2026-12'),
    'GET /api/budget/auto/runs': runs,
    'POST /api/budget/auto/runs/seen': { ok: true },
    ...more,
  });
}

const over = (via: string, ...categories: { name: string; amount: number }[]) => ({ kind: 'overfunded', via, categories });

describe('telling you what auto budget did', () => {
  it('says while it runs, and fetches the budget afresh once a run you didn’t see finishes', async () => {
    localStorage.setItem('budget.lastAutoBudgetRun', 'old');
    const replies = [
      { runs: [run('new', { status: 'running', finishedAt: null, outcome: null }), run('old')], running: true, unseen: 0 },
      { runs: [run('new'), run('old')], running: false, unseen: 0 },
    ];
    const api = setUp(() => (replies.length > 1 ? replies.shift() : replies[0]));
    renderApp('/budget/2026-12');
    expect(await screen.findByText('Auto budget is running')).toBeInTheDocument();
    expect(screen.getByText('ACME Payroll paid in £2,500.00 as it arrived. The budget will update when it’s done.')).toBeInTheDocument();
    const before = api.sent('GET', '/api/budget/2026-12').length;
    await waitFor(
      () => {
        expect(screen.queryByText('Auto budget is running')).not.toBeInTheDocument();
      },
      { timeout: 6000 },
    );
    await waitFor(() => {
      expect(localStorage.getItem('budget.lastAutoBudgetRun')).toBe('new');
    });
    await waitFor(() => {
      expect(api.sent('GET', '/api/budget/2026-12').length).toBeGreaterThan(before);
    });
    expect(screen.queryByText(/Auto budget assigned/)).not.toBeInTheDocument();
  }, 20_000);

  it('says what ran since you last looked, until you dismiss it', async () => {
    const api = setUp({ runs: [run('run-1')], running: false, unseen: 1 });
    const { user } = renderApp('/budget/2026-12');
    expect(await screen.findByText('Auto budget assigned £500.00')).toBeInTheDocument();
    expect(screen.getByText(/^ACME Payroll paid in £2,500\.00 as it arrived, 14 Dec/)).toBeInTheDocument();
    expect(localStorage.getItem('budget.lastAutoBudgetRun')).toBe('run-1');
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/budget/auto/runs/seen')).toHaveLength(1);
    });
    expect(api.sent('POST', '/api/budget/auto/runs/seen')[0]?.body).toEqual({ startedAt: '2026-12-14T12:00:00.000Z' });
    await waitFor(() => {
      expect(screen.queryByText('Auto budget assigned £500.00')).not.toBeInTheDocument();
    });
  });

  it('counts the runs you missed, and opens what they did', async () => {
    const twice = {
      kind: 'income',
      via: 'daily sync',
      income: [
        { date: '2026-12-14', payee: 'ACME Payroll', amount: 100_000 },
        { date: '2026-12-14', payee: 'Bonus Ltd', amount: 5000 },
      ],
    };
    const runs = [
      run('run-2', { trigger: twice, status: 'failed', outcome: null, error: 'Database is down' }),
      run('run-1', { trigger: { kind: 'manual' } }),
      run('run-0', { startedAt: '2026-12-13T12:00:00.000Z' }),
    ];
    const api = setUp({ runs, running: false, unseen: 2 });
    const { user } = renderApp('/budget/2026-12');
    expect(await screen.findByText('Auto budget ran 2 times since you last looked')).toBeInTheDocument();
    expect(screen.getByText(/^Last: 2 payments came in, £1,050\.00 in all at the daily sync/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'See what it did' }));
    expect(await screen.findByRole('heading', { name: 'History' })).toBeInTheDocument();
    expect(screen.queryByText('Auto budget ran 2 times since you last looked')).not.toBeInTheDocument();
    expect(await screen.findByText('It stopped part of the way through: Database is down')).toBeInTheDocument();
    await waitFor(() => {
      expect(api.sent('POST', '/api/budget/auto/runs/seen')[0]?.body).toEqual({ startedAt: runs[0]?.startedAt });
    });
  });

  it('says when a sync left categories overfunded', async () => {
    const gym = { name: 'Gym', amount: 500 };
    setUp({
      runs: [
        run('run-2', { trigger: over('webhook', gym) }),
        run('run-1', { trigger: over('daily sync', gym, { name: 'Phone', amount: 400 }) }),
      ],
      running: false,
      unseen: 1,
    });
    const { user } = renderApp('/budget/2026-12');
    expect(await screen.findByText(/^Gym became overfunded by £5\.00 as a payment arrived, 14 Dec/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'See what it did' }));
    expect(await screen.findByText(/2 categories became overfunded, by £9\.00 in all, at the daily sync$/)).toBeInTheDocument();
  });

  it('says nothing when there’s nothing new, or the runs can’t be read', async () => {
    setUp({ runs: [run('run-1')], running: false, unseen: 0 });
    renderApp('/budget/2026-12');
    expect(await screen.findByRole('button', { name: 'Auto budget' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'What auto budget did' })).not.toBeInTheDocument();
    await waitFor(() => {
      expect(localStorage.getItem('budget.lastAutoBudgetRun')).toBe('run-1');
    });
    expect(screen.queryByText(/Auto budget assigned/)).not.toBeInTheDocument();
  });

  it('says nothing when the runs you missed were none that income set off', async () => {
    setUp({ runs: [run('run-1', { trigger: { kind: 'manual' } })], running: false, unseen: 1 });
    renderApp('/budget/2026-12');
    expect(await screen.findByRole('button', { name: 'Auto budget' })).toBeInTheDocument();
    await waitFor(() => {
      expect(localStorage.getItem('budget.lastAutoBudgetRun')).toBe('run-1');
    });
    expect(screen.queryByRole('button', { name: 'See what it did' })).not.toBeInTheDocument();
  });

  it('says when it can’t note that you’ve seen them', async () => {
    setUp(
      { runs: [run('run-1')], running: false, unseen: 1 },
      { 'POST /api/budget/auto/runs/seen': { status: 500, body: { error: 'No' } } },
    );
    renderApp('/auto-budget');
    expect(await screen.findByText('No')).toBeInTheDocument();
  });
});

const figures = async () => {
  const label = await screen.findByText('To share out');
  return Array.from(label.closest('dl')?.children ?? [], (figure) => figure.textContent);
};

const names = (table: HTMLElement) =>
  within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => cellsIn(row)[0]?.textContent);

const paid = ({ date, amount, had = 0, name = 'Cleaner' }: { date: string; amount: number; had?: number; name?: string }) => ({
  month: date.slice(0, 7),
  categoryId: 'home',
  categoryName: 'Home',
  amount,
  reason: { kind: 'payment', name, date, cost: 2000, had },
});

describe('what auto budget did', () => {
  const steps = [
    { month: '2026-12', categoryId: 'fun', categoryName: 'Fun', amount: 2000, reason: { kind: 'overspend', overspent: 2000 } },
    { month: '2026-12', categoryId: 'food', categoryName: 'Food', amount: 1000, reason: { kind: 'overspend', overspent: 1500 } },
    { month: '2027-01', categoryId: 'fun', categoryName: 'Fun', amount: 700, reason: { kind: 'overspend', overspent: 700, ahead: true } },
    {
      month: '2027-01',
      categoryId: 'rent',
      categoryName: 'Rent',
      amount: 100_000,
      reason: { kind: 'payment', name: 'Landlord', date: '2027-01-01', cost: 100_000, had: 0 },
    },
    {
      month: '2026-12',
      categoryId: 'phone',
      categoryName: 'Phone',
      amount: 2000,
      reason: { kind: 'target', date: '2026-12-31', rule: rule({ amount: 3000 }), goal: 3000, had: 1000 },
    },
    {
      month: '2027-01',
      categoryId: 'car',
      categoryName: 'Car',
      amount: 500,
      reason: { kind: 'target', rule: rule({ kind: 'yearly', amount: 12_000, dueDate: '2027-06-01', unit: 'year' }), goal: 1000, had: 0 },
    },
    {
      month: '2027-01',
      categoryId: 'boiler',
      categoryName: 'Boiler',
      amount: 800,
      reason: { kind: 'target', rule: rule({ kind: 'yearly', amount: 12_000, dueDate: '2027-06-01', unit: 'year' }), goal: 0, had: -1000 },
    },
    {
      month: '2027-01',
      categoryId: 'gym',
      categoryName: 'Gym',
      amount: 1000,
      reason: { kind: 'payment', name: 'PureGym', date: '2027-01-05', cost: 3500, had: 500 },
    },
  ];
  const full = run('full', {
    outcome: {
      available: 106_500,
      assigned: 106_500,
      left: 0,
      periods: [
        { start: '2026-12-14', end: '2026-12-27', month: '2026-12' },
        { start: '2026-12-28', end: '2027-01-27', month: '2027-01' },
      ],
      steps,
      pots: {
        moves: [
          { name: 'Bills', amount: 100_000, error: null },
          { name: 'Holiday', amount: -2000, error: 'Refused' },
        ],
        error: null,
      },
    },
  });

  it('shows money put back in later months apart from what it assigned', async () => {
    setUp({
      runs: [{ ...full, outcome: { ...full.outcome, putBack: 1500, available: 105_000, assigned: 105_000 } }],
      running: false,
      unseen: 0,
    });
    renderApp('/auto-budget');
    expect(await figures()).toEqual([
      'Put back in later months£15.00',
      'To share out£1,050.00',
      'Assigned£1,050.00',
      'Left in Ready to Assign£0.00',
    ]);
  });

  it('says so when putting money back was all it did', async () => {
    const outcome = { putBack: 1500, assigned: 0, left: 0, periods: [], steps: [], pots: null };
    setUp({
      runs: [run('all', { outcome: { ...outcome, available: 0 } }), run('some', { outcome: { ...outcome, available: 500, left: 500 } })],
      running: false,
      unseen: 0,
    });
    const { user } = renderApp('/auto-budget');
    expect(
      await screen.findByText('It put back £15.00 that had been taken out of later months. That left no money to share out.'),
    ).toBeInTheDocument();
    await user.click(screen.getAllByText('Auto budget had nothing to assign')[1] as HTMLElement);
    expect(
      await screen.findByText('It put back £15.00 that had been taken out of later months. Everything else already had what it needed.'),
    ).toBeInTheDocument();
  });

  it('explains each amount it gave, month by month, and the pots it moved money between', async () => {
    setUp({ runs: [full], running: false, unseen: 0 });
    renderApp('/auto-budget');
    expect(await figures()).toEqual(['To share out£1,065.00', 'Assigned£1,065.00', 'Left in Ready to Assign£0.00']);
    expect(screen.getByText(/It planned one pay period at a time: 14 Dec to 27 Dec, then 28 Dec to 27 Jan 2027\./)).toBeInTheDocument();

    const rows = (name: string) =>
      within(screen.getByRole('table', { name }))
        .getAllByRole('row')
        .slice(1)
        .map((row) => cellsIn(row).map((cell) => cell.textContent));
    expect(screen.getAllByRole('region').map((region) => region.getAttribute('aria-label'))).toEqual([
      'Covered overspending',
      'Targets for December 2026',
      'Scheduled payments in January 2027',
      'Savings targets in January 2027',
      'Moved between pots',
    ]);
    expect(screen.getAllByText(/Overspending doesn’t come out of next month’s money|overspending doesn’t come out/)).toHaveLength(1);
    expect(rows('Covered overspending')).toEqual([
      ['Fun', 'Overspent by £20.00', '£20.00'],
      ['Food', 'Overspent by £15.00', '£10.00£5.00 still short'],
      ['Fun', 'Had £7.00 less than nothing in January 2027', '£7.00'],
    ]);
    expect(rows('Targets for December 2026')).toEqual([['Phone', '£30.00 by the last day of each month, due 31 Dec', '£20.00']]);
    expect(rows('Scheduled payments in January 2027')).toEqual([
      ['Rent', 'Landlord, £1,000.00 due 1 Jan 2027', '£1,000.00'],
      ['Gym', 'PureGym, £35.00 due 5 Jan 2027', '£10.00£20.00 still short'],
    ]);
    expect(rows('Savings targets in January 2027')).toEqual([
      ['Car', '£120.00 by 1 Jun each year', '£5.00£5.00 still short'],
      ['Boiler', '£120.00 by 1 Jun each year. Got back what had been taken out of it.', '£8.00£2.00 still short'],
    ]);
    expect(rows('Moved between pots')).toEqual([
      ['Bills', 'Moved into the pot', '£1,000.00'],
      ['Holiday', 'Couldn’t move out of the pot: Refused', '£20.00'],
    ]);
    expect(screen.getByRole('region', { name: 'Scheduled payments in January 2027' })).toHaveTextContent('£1,010.00 in all');
  });

  const weekly = ({
    id,
    categoryName,
    target,
    date,
    amount,
    goal,
    had,
  }: {
    id: string;
    categoryName: string;
    target: Record<string, unknown>;
    date: string;
    amount: number;
    goal: number;
    had: number;
  }) => ({
    month: '2026-12',
    categoryId: id,
    categoryName,
    amount,
    reason: { kind: 'target', date, rule: rule({ kind: 'weekly', unit: 'week', amount: 1000, ...target }), goal, had },
  });

  it('gives a weekly target one row for the whole month', async () => {
    const food = { dueDate: '2026-12-05' };
    const coffee = { kind: 'custom', unit: 'day', amount: 200, dueDate: '2026-12-01' };
    const steps = [
      weekly({ id: 'food', categoryName: 'Food', target: food, date: '2026-12-12', amount: 1000, goal: 2000, had: 1000 }),
      weekly({ id: 'coffee', categoryName: 'Coffee', target: coffee, date: '2026-12-01', amount: 200, goal: 200, had: 0 }),
      weekly({ id: 'food', categoryName: 'Food', target: food, date: '2026-12-19', amount: 1000, goal: 3000, had: 2000 }),
      weekly({ id: 'coffee', categoryName: 'Coffee', target: coffee, date: '2026-12-02', amount: 200, goal: 400, had: 200 }),
      weekly({ id: 'food', categoryName: 'Food', target: food, date: '2026-12-26', amount: 1000, goal: 4000, had: 3000 }),
    ];
    setUp({ runs: [run('weeks', { outcome: { ...full.outcome, steps } })], running: false, unseen: 0 });
    renderApp('/auto-budget');
    const table = await screen.findByRole('table', { name: 'Targets for December 2026' });
    expect(cellsIn(table).map((cell) => cell.textContent)).toEqual([
      'Food',
      '£40.00 by the 1st of each month, due on 5th, 12th, 19th, 26th of December',
      '£30.00',
      'Coffee',
      '£62.00 by the 1st of each month, due 31 times in December',
      '£4.00£58.00 still short',
    ]);
  });

  it('gives a payment made several times in a month one row', async () => {
    const daily = ['01', '02', '03', '04', '05', '06'].map((day) => paid({ date: `2027-01-${day}`, amount: 2000, name: 'Parking' }));
    const steps = [
      paid({ date: '2026-12-11', amount: 1500, had: 500 }),
      paid({ date: '2026-12-15', amount: 2000, name: 'Window cleaner' }),
      paid({ date: '2026-12-18', amount: 2000 }),
      paid({ date: '2026-12-25', amount: 700 }),
      paid({ date: '2027-01-01', amount: 2000 }),
      ...daily,
    ];
    setUp({ runs: [run('cleans', { outcome: { ...full.outcome, steps } })], running: false, unseen: 0 });
    renderApp('/auto-budget');
    const december = await screen.findByRole('table', { name: 'Scheduled payments in December 2026' });
    expect(cellsIn(december).map((cell) => cell.textContent)).toEqual([
      'Home',
      'Cleaner, £60.00 due on 11th, 18th, 25th of December',
      '£42.00£13.00 still short',
      'Home',
      'Window cleaner, £20.00 due 15 Dec',
      '£20.00',
    ]);
    const january = screen.getByRole('table', { name: 'Scheduled payments in January 2027' });
    expect(cellsIn(january).map((cell) => cell.textContent)).toEqual([
      'Home',
      'Cleaner, £20.00 due 1 Jan 2027',
      '£20.00',
      'Home',
      'Parking, £120.00 due 6 times in January',
      '£120.00',
    ]);
  });

  it('says when a target asks for less because money was moved out', async () => {
    const food = weekly({
      id: 'food',
      categoryName: 'Food',
      target: { dueDate: '2026-12-05' },
      date: '2026-12-26',
      amount: 500,
      goal: 3500,
      had: 3000,
    });
    const steps = [{ ...food, reason: { ...food.reason, givenUp: 500 } }];
    setUp({ runs: [run('less', { outcome: { ...full.outcome, steps } })], running: false, unseen: 0 });
    renderApp('/auto-budget');
    const table = await screen.findByRole('table', { name: 'Targets for December 2026' });
    expect(cellsIn(table).map((cell) => cell.textContent)).toEqual([
      'Food',
      '£40.00 by the 1st of each month, due on 5th, 12th, 19th, 26th of December. Asks for £5.00 less, as you moved that out.',
      '£5.00',
    ]);
  });

  const yearly = ({ id, categoryName, dueDate }: { id: string; categoryName: string; dueDate: string }) => ({
    month: '2026-12',
    categoryId: id,
    categoryName,
    amount: 1000,
    reason: { kind: 'target', rule: rule({ kind: 'yearly', amount: 12_000, dueDate, unit: 'year' }), goal: 1000, had: 0 },
  });

  it('splits targets due in the month from those being saved up for', async () => {
    const outcome = {
      ...full.outcome,
      steps: [
        yearly({ id: 'car', categoryName: 'Car', dueDate: '2026-06-01' }),
        yearly({ id: 'gifts', categoryName: 'Gifts', dueDate: '2025-12-20' }),
        steps[4],
      ],
    };
    setUp({ runs: [run('split', { outcome })], running: false, unseen: 0 });
    renderApp('/auto-budget');
    expect(names(await screen.findByRole('table', { name: 'Targets for December 2026' }))).toEqual(['Gifts', 'Phone']);
    expect(names(screen.getByRole('table', { name: 'Savings targets in December 2026' }))).toEqual(['Car']);
  });

  it('says when a snoozed target only got back what it already had', async () => {
    const snoozed = {
      month: '2026-12',
      categoryId: 'food',
      categoryName: 'Food',
      amount: 3000,
      reason: {
        kind: 'target',
        rule: rule({ kind: 'weekly', unit: 'week', amount: 1000, dueDate: '2026-12-05' }),
        goal: 0,
        had: -3000,
        snoozed: true,
      },
    };
    setUp({ runs: [run('snoozed', { outcome: { ...full.outcome, steps: [snoozed] } })], running: false, unseen: 0 });
    renderApp('/auto-budget');
    const table = await screen.findByRole('table', { name: 'Savings targets in December 2026' });
    expect(cellsIn(table).map((cell) => cell.textContent)).toEqual([
      'Food',
      '£10.00 every Saturday, snoozed. Got back what it already had.',
      '£30.00',
    ]);
  });

  it('shows what it took back from overfunded categories, before the rest', async () => {
    const took = {
      month: '2026-12',
      categoryId: 'phone',
      categoryName: 'Phone',
      amount: -5000,
      reason: { kind: 'overfunded', rule: rule({ amount: 3000 }), goal: 3000, had: 8000 },
    };
    const noTarget = {
      ...took,
      categoryId: 'tv',
      categoryName: 'TV',
      amount: -999,
      reason: { ...took.reason, rule: null, goal: 1599, had: 2598 },
    };
    const noNeed = {
      ...took,
      categoryId: 'parking',
      categoryName: 'Parking',
      amount: -12_500,
      reason: { ...took.reason, rule: null, goal: 0, had: 12_500 },
    };
    const outcome = (overrides: Record<string, unknown>) => ({
      outcome: { available: 0, assigned: 0, left: 0, periods: [], steps: [took], pots: null, ...overrides },
    });
    setUp({
      runs: [
        run('covered', outcome({ available: 5000, assigned: 2000, left: 3000, steps: [steps[0], took, noTarget, noNeed] })),
        run('kept', outcome({ available: 5000, left: 5000 })),
        run('negative', outcome({ left: -1000 })),
      ],
      running: false,
      unseen: 0,
    });
    const { user } = renderApp('/auto-budget');
    expect(await figures()).toEqual(['Taken back first£184.99', 'To share out£50.00', 'Assigned£20.00', 'Left in Ready to Assign£30.00']);
    expect(screen.getAllByRole('region').map((region) => region.getAttribute('aria-label'))).toEqual([
      'Took back from overfunded categories',
      'Covered overspending',
    ]);
    const table = screen.getByRole('table', { name: 'Took back from overfunded categories' });
    expect(within(table).getByRole('columnheader', { name: 'Taken back' })).toBeInTheDocument();
    expect(cellsIn(table).map((cell) => cell.textContent)).toEqual([
      'Phone',
      'Had £80.00 towards £30.00 by the last day of each month',
      '£50.00',
      'TV',
      'Had £25.98, and its scheduled payments need £15.99',
      '£9.99',
      'Parking',
      'Had £125.00, with no target or scheduled payments that need it',
      '£125.00',
    ]);

    const others = screen.getAllByText('Auto budget put £50.00 back in Ready to Assign');
    expect(others).toHaveLength(2);
    for (const other of others) {
      await user.click(other);
    }
    expect(await screen.findByText(/There was £50\.00 to share out, but .* so it assigned nothing\.$/)).toBeInTheDocument();
    expect(await screen.findByText(/That still left no money to share out\.$/)).toBeInTheDocument();
  });

  it('lists each run, opening the one asked for', async () => {
    const runs = [
      run('running', { status: 'running', finishedAt: null, outcome: null, trigger: { ...payroll, via: 'sync' } }),
      run('nothing', {
        outcome: { ...full.outcome, available: 5000, assigned: 0, left: 5000, steps: [], periods: [], pots: { moves: [], error: null } },
      }),
      run('empty', {
        outcome: { ...full.outcome, available: 0, assigned: 0, left: 0, steps: [], pots: { moves: [], error: 'Monzo is down' } },
      }),
      run('stopped', { status: 'failed', outcome: null, error: 'It stopped before it finished' }),
    ];
    setUp({ runs, running: true, unseen: 0 });
    const { user } = renderApp('/auto-budget?run=nothing');
    expect(
      await screen.findByText(
        'There was £50.00 to share out, but every overspent category, payment and target already had what it needed, so it changed nothing.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('The pots already held the right amounts.')).toBeInTheDocument();
    expect(screen.queryByText(/It planned one pay period/)).not.toBeInTheDocument();
    expect(screen.getByText('Running')).toBeInTheDocument();
    expect(screen.getByText('Didn’t finish')).toBeInTheDocument();
    expect(screen.getAllByText('Auto budget had nothing to assign')).toHaveLength(2);
    expect(screen.getByText(/ACME Payroll paid in £2,500\.00 when you synced$/)).toBeInTheDocument();

    await user.click(screen.getByText('Auto budget is running'));
    expect(await screen.findByText('It’s sharing out your money now. This will fill in when it’s done.')).toBeInTheDocument();
    await user.click(screen.getAllByText('Auto budget had nothing to assign')[1] as HTMLElement);
    expect(await screen.findByText('There was no money in Ready to Assign, so it changed nothing.')).toBeInTheDocument();
    expect(screen.getByText('Couldn’t move money between pots: Monzo is down')).toBeInTheDocument();
    await user.click(screen.getByText('Auto budget didn’t finish'));
    expect(await screen.findByText('It stopped part of the way through: It stopped before it finished')).toBeInTheDocument();
  });

  it('says when it hasn’t run yet, or the runs can’t be read', async () => {
    setUp({ runs: [], running: false, unseen: 0 });
    renderApp('/auto-budget');
    expect(await screen.findByText('Auto budget hasn’t run yet.')).toBeInTheDocument();
  });

  it('says when the runs can’t be read', async () => {
    setUp({ status: 500, body: { error: 'Database is down' } });
    renderApp('/auto-budget');
    expect(await screen.findByText('Couldn’t load your history')).toBeInTheDocument();
  });
});
