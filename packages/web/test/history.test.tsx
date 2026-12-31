import { cellsIn } from '#test/support/finding.ts';
import { hasText } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { mockApi, renderApp, type ApiRequest } from './support/harness.tsx';

const run = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  trigger: { kind: 'manual' },
  status: 'done',
  startedAt: '2026-12-14T12:00:00.000Z',
  finishedAt: '2026-12-14T12:00:01.000Z',
  outcome: { available: 5000, assigned: 5000, left: 0, periods: [], steps: [], pots: null },
  error: null,
  ...overrides,
});
const auto = ({ id, at, overrides = {} }: { id: string; at: string; overrides?: Record<string, unknown> }) => ({
  id,
  at,
  kind: 'auto',
  run: run(id, overrides),
});
interface BudgetEntry {
  id: string;
  at: string;
  how: string;
  changes: { name: string; amount: number }[];
}

const budget = ({ id, at, how, changes }: BudgetEntry) => ({
  id,
  at,
  kind: 'budget',
  month: '2026-12',
  how,
  changes,
});
const pot = ({ id, at, amount, error = null }: { id: string; at: string; amount: number; error?: string | null }) => ({
  id,
  at,
  kind: 'pot',
  name: 'Bills',
  amount,
  error,
});

const NO_RUNS = { runs: [], running: false, unseen: 0 };

function setUp(history: unknown, runs: unknown = NO_RUNS) {
  return mockApi({
    'GET /api/accounts': [],
    'GET /api/history': history,
    'GET /api/budget/auto/runs': runs,
    'POST /api/budget/auto/runs/seen': { ok: true },
  });
}

const titles = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map((item) => item.querySelector('.historyWhat')?.textContent);

describe('history', () => {
  it('lists what happened under the day it happened, newest first', async () => {
    setUp({
      entries: [
        budget({
          id: 'b1',
          at: '2026-12-14T15:05:00Z',
          how: 'move',
          changes: [
            { name: 'Fun', amount: -2000 },
            { name: 'Food', amount: 2000 },
          ],
        }),
        budget({ id: 'b2', at: '2026-12-14T14:00:00Z', how: 'assign', changes: [{ name: 'Food', amount: 1500 }] }),
        budget({ id: 'b3', at: '2026-12-14T13:00:00Z', how: 'assign', changes: [{ name: 'Food', amount: -500 }] }),
        auto({ id: 'a1', at: '2026-12-14T12:00:00Z' }),
        pot({ id: 'p1', at: '2026-12-13T12:00:00Z', amount: 2000 }),
        { ...pot({ id: 'p2', at: '2026-12-13T11:00:00Z', amount: -300 }), name: null },
        pot({ id: 'p3', at: '2026-12-13T10:00:00Z', amount: 700, error: 'Monzo is down.' }),
      ],
      next: null,
    });
    const { user } = renderApp('/history');
    expect(titles(await screen.findByRole('list', { name: /^Monday,? 14 December$/ }))).toEqual([
      'Moved £20.00 from Fun to Food',
      'Moved £15.00 from Ready to Assign to Food',
      'Moved £5.00 from Food to Ready to Assign',
      'Auto budget assigned £50.00You pressed Auto budget',
    ]);
    expect(titles(screen.getByRole('list', { name: /^Sunday,? 13 December$/ }))).toEqual([
      'Moved £20.00 into the Bills pot',
      'Moved £3.00 out of a pot',
      'Couldn’t move £7.00 into the Bills potMonzo is down',
    ]);
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();

    const entry = screen.getByRole('button', { name: /Auto budget assigned £50\.00/ });
    expect(entry).toHaveAttribute('aria-expanded', 'false');
    await user.click(entry);
    expect(screen.getByText('To share out')).toBeInTheDocument();
    await user.click(entry);
    expect(screen.queryByText('To share out')).not.toBeInTheDocument();
  });

  it('says when each thing happened, and which month a change was to when it wasn’t that month’s', async () => {
    const changes = [{ name: 'Food', amount: 1500 }];
    setUp({
      entries: [
        budget({ id: 'b1', at: '2026-12-14T15:05:00Z', how: 'assign', changes }),
        { ...budget({ id: 'b2', at: '2026-12-14T14:00:00Z', how: 'assign', changes }), month: '2027-01' },
      ],
      next: null,
    });
    renderApp('/history');
    const [thisMonth, nextMonth] = within(await screen.findByRole('list', { name: /^Monday,? 14 December$/ })).getAllByRole('listitem');
    expect(thisMonth).toHaveTextContent('15:05');
    expect(thisMonth).not.toHaveTextContent('budget');
    expect(nextMonth).toHaveTextContent('January 2027 budget');
  });

  it('opens a reset to say what each category gave back', async () => {
    setUp({
      entries: [
        budget({
          id: 'b1',
          at: '2026-12-14T15:00:00Z',
          how: 'reset available',
          changes: [
            { name: 'Fun', amount: -2000 },
            { name: 'Food', amount: -100 },
          ],
        }),
        budget({ id: 'b2', at: '2026-12-14T14:00:00Z', how: 'reset assigned', changes: [{ name: 'Fun', amount: -900 }] }),
        budget({ id: 'b3', at: '2026-12-14T13:00:00Z', how: 'reset overfunded', changes: [{ name: 'Fun', amount: -50 }] }),
      ],
      next: null,
    });
    const { user } = renderApp('/history');
    await user.click(await screen.findByRole('button', { name: /Reset what’s available in December 2026/ }));
    const cells = cellsIn(screen.getByRole('table', { name: 'Put back in Ready to Assign' }));
    expect(cells.map((cell) => cell.textContent)).toEqual(['Fun', '£20.00', 'Food', '£1.00']);
    expect(screen.getByRole('button', { name: /Reset what’s assigned in December 2026/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reset what’s overfunded in December 2026/ })).toBeInTheDocument();
  });

  it('opens a review to say what each category gained or gave back', async () => {
    const changes = [
      { name: 'Fun', amount: -2000 },
      { name: 'Food', amount: 1500 },
    ];
    setUp({ entries: [budget({ id: 'b1', at: '2026-12-14T15:00:00Z', how: 'review', changes })], next: null });
    const { user } = renderApp('/history');
    await user.click(await screen.findByRole('button', { name: /Changed what’s assigned in December 2026/ }));
    const cells = cellsIn(screen.getByRole('table', { name: 'Changed to fit new targets' }));
    expect(cells.map((cell) => cell.textContent)).toEqual(['Fun', '-£20.00', 'Food', '£15.00']);
  });

  it('shows only one kind when asked, and fetches earlier entries', async () => {
    const next = { before: '2026-12-14T15:00:00.000000Z', beforeId: 'p1' };
    const api = setUp(({ query }: ApiRequest) => {
      if (query.get('show') === 'budget') {
        return { entries: [], next: null };
      }
      if (hasText(query.get('beforeId'))) {
        return { entries: [pot({ id: 'p2', at: '2026-12-14T14:00:00Z', amount: 100 })], next: null };
      }
      return { entries: [pot({ id: 'p1', at: '2026-12-14T15:00:00Z', amount: 200 })], next };
    });
    const { user } = renderApp('/history');
    await user.click(await screen.findByText('Pots'));
    await waitFor(() => {
      expect(api.sent('GET', '/api/history').at(-1)?.query.get('show')).toBe('pots');
    });
    await user.click(await screen.findByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('Moved £1.00 into the Bills pot')).toBeInTheDocument();
    expect(screen.getByText('Moved £2.00 into the Bills pot')).toBeInTheDocument();
    expect(Object.fromEntries(api.sent('GET', '/api/history').at(-1)?.query ?? [])).toEqual({ show: 'pots', ...next });

    await user.click(screen.getByText('Budget', { selector: '.ant-segmented-item-label' }));
    expect(await screen.findByText(/^No changes yet\./)).toBeInTheDocument();
    await user.click(screen.getByText('All'));
    expect(await screen.findByText('Moved £2.00 into the Bills pot')).toBeInTheDocument();
  });

  it('looks again while auto budget is running', async () => {
    const running = auto({ id: 'a1', at: '2026-12-14T12:00:00Z', overrides: { status: 'running', finishedAt: null, outcome: null } });
    let asked = 0;
    setUp(() => ({ entries: [asked++ === 0 ? running : auto({ id: 'a1', at: '2026-12-14T12:00:00Z' })], next: null }));
    renderApp('/history');
    expect(await screen.findByText('Running')).toBeInTheDocument();
    expect(await screen.findByText('Auto budget assigned £50.00', {}, { timeout: 6000 })).toBeInTheDocument();
  }, 20_000);

  it('leaves auto budget’s news unseen while its runs aren’t listed', async () => {
    const news = { runs: [run('a1', { trigger: { kind: 'income', via: 'webhook', income: [] } })], running: false, unseen: 1 };
    const api = setUp({ entries: [], next: null }, news);
    const { user } = renderApp('/history?show=pots');
    expect(await screen.findByText('The app hasn’t moved money between pots yet.')).toBeInTheDocument();
    await waitFor(() => {
      expect(localStorage.getItem('budget.lastAutoBudgetRun')).toBe('a1');
    });
    expect(api.sent('POST', '/api/budget/auto/runs/seen')).toHaveLength(0);
    await user.click(screen.getByText('All'));
    await waitFor(() => {
      expect(api.sent('POST', '/api/budget/auto/runs/seen')).toHaveLength(1);
    });
  });

  it('opens the run an older notification was about', async () => {
    const api = setUp({
      entries: [auto({ id: 'a2', at: '2026-12-14T13:00:00Z' }), auto({ id: 'a1', at: '2026-12-14T12:00:00Z' })],
      next: null,
    });
    renderApp('/auto-budget?run=a1');
    const [newer, older] = await screen.findAllByRole('button', { name: /Auto budget assigned/ });
    expect(older).toHaveAttribute('aria-expanded', 'true');
    expect(newer).toHaveAttribute('aria-expanded', 'false');
    expect(api.sent('GET', '/api/history').map(({ query }) => query.get('show'))).toContain('auto');
  });
});
