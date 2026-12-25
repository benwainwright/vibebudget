import { currentMonth, DASHBOARD_SECTIONS } from '@budget/core';
import { act, screen, waitFor, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { account, mockApi, renderApp } from './harness.tsx';

const dragEnd = vi.hoisted(() => ({ current: null as ((event: unknown) => void) | null }));
vi.mock('@dnd-kit/core', async (original) => {
  const real = await original<typeof import('@dnd-kit/core')>();
  return {
    ...real,
    DndContext: (props: Parameters<typeof real.DndContext>[0]) => {
      dragEnd.current = props.onDragEnd as (event: unknown) => void;
      return createElement(real.DndContext, props);
    },
  };
});

const dashboard = {
  period: { from: '2026-12-01', to: '2026-12-31', fromPay: false },
  billsAtRisk: [],
  upcoming: [],
  toCategorise: [],
  recent: [],
  month: '2026-12',
};
const groups = [
  { id: 'g2', name: 'Bills', sortOrder: 2, potId: null },
  { id: 'g1', name: 'Everyday', sortOrder: 1, potId: null },
];
const category = (id: string, groupId: string, name: string, sortOrder = 1, hidden = false) => ({
  id,
  groupId,
  name,
  sortOrder,
  hidden,
  potId: null,
});
const categories = [
  category('eat', 'g1', 'Eating out', 2),
  category('food', 'g1', 'Groceries'),
  category('rent', 'g2', 'Rent'),
  category('old', 'g1', 'Old', 3, true),
];
const line = (id: string, name: string, available: number, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  available,
  hidden: false,
  target: null,
  targetFunded: 0,
  ...extra,
});
const budget = {
  month: currentMonth(),
  groups: [
    {
      categories: [
        line('food', 'Groceries', 12000, { target: 30000, targetFunded: 20000 }),
        line('eat', 'Eating out', -2500),
        line('old', 'Old', -100, { hidden: true }),
        line('rent', 'Rent', 0),
      ],
    },
  ],
};
const trend = (perMonth: number) => ({ from: '2027-01', to: '2027-12', start: 100000, end: 100000 + perMonth * 11, perMonth });
const forecast = (fields: Record<string, unknown> = {}) => ({
  firstShortDay: null,
  firstEmptyDay: null,
  lowest: { date: '2027-03-01', balance: 4200, setAside: 0 },
  funding: { to: '2027-12-31', balances: true, gaps: [], trend: trend(0) },
  ...fields,
});
const layout = (fields: Record<string, unknown> = {}) => ({ order: [...DASHBOARD_SECTIONS], hidden: [], categories: [], ...fields });
const base = (extra: Record<string, unknown> = {}) => {
  let saved: unknown = null;
  return mockApi({
    'GET /api/accounts': [account()],
    'GET /api/dashboard': dashboard,
    'GET /api/categories': { groups, categories },
    [`GET /api/budget/${currentMonth()}`]: budget,
    'GET /api/transactions/awaiting': [],
    'GET /api/recurring/suggestions': [],
    'GET /api/reports/forecast': forecast(),
    'GET /api/settings/dashboard': layout(),
    ...extra,
    ...(extra['GET /api/settings/dashboard'] ? { 'GET /api/settings/dashboard': () => saved ?? extra['GET /api/settings/dashboard'] } : {}),
    'PUT /api/settings/dashboard': ({ body }: { body: unknown }) => (saved = body),
  });
};
const sectionOrder = () => [...document.querySelectorAll('[data-section]')].map((element) => element.getAttribute('data-section'));

afterEach(() => {
  localStorage.clear();
});

describe('the home page’s sections', () => {
  it('warns of overspent categories, says whether the forecast drops below zero, and links to it', async () => {
    base();
    renderApp('/');
    const over = await screen.findByTestId('overspent');
    expect(over).toHaveTextContent('Eating out£25.00 over');
    // Hidden ones too: they come out of next month's money all the same.
    expect(over).toHaveTextContent('Old£1.00 over');
    expect(within(over).getByRole('link', { name: 'Cover Eating out' })).toHaveAttribute('href', expect.stringMatching(/^\/cover\//));
    expect(within(over).queryByRole('link', { name: 'Cover it in the budget' })).not.toBeInTheDocument();
    const summary = await screen.findByTestId('forecast-summary');
    expect(summary).toHaveTextContent(
      'The budget balancesEvery target and payment in the next 12 months is funded, up to 31 Dec 2027, and the lowest you’d have on hand each month is holding steady.',
    );
    expect(summary).toHaveTextContent('At its lowest, on 1 Mar 2027, you’d have £42.00.');
    expect(within(summary).getByRole('link', { name: 'See the forecast' })).toHaveAttribute('href', '/forecast?months=12');
  });

  it('says when money runs out, and leaves out the overspent card when nothing is', async () => {
    const api = base({
      'GET /api/reports/forecast': forecast({
        firstShortDay: '2027-01-20',
        firstEmptyDay: '2027-02-01',
        lowest: { date: '2027-02-03', balance: -500, setAside: 0 },
      }),
      [`GET /api/budget/${currentMonth()}`]: { ...budget, groups: [{ categories: [line('food', 'Groceries', 100)] }] },
      'GET /api/settings/dashboard': layout({ categories: ['food'] }),
    });
    renderApp('/');
    expect(await screen.findByText('Money drops below zero on 1 Feb 2027')).toBeInTheDocument();
    expect(screen.getByText('You’d be using money set aside for longer targets from 20 Jan 2027.')).toBeInTheDocument();
    // The budget has loaded, so the card is missing because nothing is overspent.
    expect(await screen.findByTestId('summary-Groceries')).toBeInTheDocument();
    expect(document.querySelector('[data-section="overspent"]')).toBeEmptyDOMElement();
    expect(api.sent('GET', '/api/reports/forecast')[0]?.query.toString()).toBe('months=12');
  });

  it('says when bills would need money set aside for longer targets', async () => {
    base({
      'GET /api/reports/forecast': forecast({
        firstShortDay: '2027-02-01',
        lowest: { date: '2027-02-03', balance: -500, setAside: 90000 },
        funding: {
          to: '2027-12-31',
          balances: false,
          trend: trend(-1250),
          gaps: [
            { date: '2027-02-01', name: 'Rent', kind: 'scheduled', short: 5000 },
            { date: '2027-03-01', name: 'Rent', kind: 'scheduled', short: 7000 },
          ],
        },
      }),
    });
    renderApp('/');
    expect(await screen.findByText('You’d need money set aside for longer targets on 1 Feb 2027')).toBeInTheDocument();
    expect(screen.getByTestId('forecast-summary')).toHaveTextContent('The budget doesn’t balance');
    expect(screen.getByTestId('forecast-summary')).toHaveTextContent(
      '1 target or payment isn’t fully funded in the next 12 months, and the lowest you’d have on hand each month is falling by about £12.50 a month. The first is Rent, £50.00 short on 1 Feb 2027.',
    );
    expect(screen.getByTestId('forecast-summary')).toHaveTextContent('you’d have -£5.00, and £900.00 set aside for longer targets.');
  });

  it('says when only the trend stops the budget balancing', async () => {
    base({
      'GET /api/reports/forecast': forecast({ funding: { to: '2027-12-31', balances: false, gaps: [], trend: trend(-3000) } }),
    });
    renderApp('/');
    expect(await screen.findByTestId('forecast-summary')).toHaveTextContent(
      'The budget doesn’t balanceEvery target and payment in the next 12 months is funded, up to 31 Dec 2027, but the lowest you’d have on hand each month is falling by about £30 a month.',
    );
  });

  it('shows why the forecast or budget couldn’t load', async () => {
    base({
      'GET /api/reports/forecast': { status: 500, body: { error: 'Forecast failed' } },
      [`GET /api/budget/${currentMonth()}`]: { status: 500, body: { error: 'Budget failed' } },
      'GET /api/settings/dashboard': layout({ categories: ['food'] }),
    });
    renderApp('/');
    expect(await screen.findByText('Forecast failed')).toBeInTheDocument();
    expect(await screen.findAllByText('Budget failed')).toHaveLength(2);
  });

  it('shows the categories chosen for the budget summary, and asks for some when there are none', async () => {
    base({ 'GET /api/settings/dashboard': layout({ categories: ['rent', 'gone', 'food'] }) });
    renderApp('/');
    const summary = await screen.findByTestId('budget-summary');
    expect([...summary.querySelectorAll('[data-testid^="summary-"]')].map((row) => row.textContent)).toEqual([
      'Rent£0.00',
      'Groceries£200.00 of £300.00 target£120.00',
    ]);
  });

  it('lays out the sections as saved, and customises them', async () => {
    const api = base({
      'GET /api/settings/dashboard': layout({
        order: ['summary', ...DASHBOARD_SECTIONS.filter((id) => id !== 'summary')],
        hidden: ['bills'],
      }),
    });
    const { user } = renderApp('/');
    await waitFor(() => {
      expect(sectionOrder()[0]).toBe('summary');
    });
    expect(sectionOrder()).not.toContain('bills');

    // With nothing chosen, the summary offers to choose.
    await user.click(screen.getByRole('button', { name: 'Choose categories' }));
    const drawer = await screen.findByRole('dialog', { name: 'Customise the home page' });
    const rows = () =>
      within(drawer)
        .getAllByTestId(/^section-/)
        .map((row) => row.getAttribute('data-testid'));
    expect(rows()[0]).toBe('section-summary');
    expect(within(drawer).getByRole('switch', { name: 'Show Bills at risk' })).not.toBeChecked();
    // Moved with the arrow keys on its handle; the first goes no higher.
    within(drawer).getByRole('button', { name: 'Move Budget summary' }).focus();
    await user.keyboard('{ArrowUp}');
    expect(rows()[0]).toBe('section-summary');
    await user.keyboard('{ArrowDown}');
    await waitFor(() => {
      expect(rows().slice(0, 2)).toEqual(['section-accounts', 'section-summary']);
    });
    await waitFor(() => {
      expect(sectionOrder().slice(0, 2)).toEqual(['accounts', 'summary']);
    });
    within(drawer).getByRole('button', { name: 'Move Budget summary' }).focus();
    await user.keyboard('{ArrowUp}');
    await waitFor(() => {
      expect(rows()[0]).toBe('section-summary');
    });
    await user.click(within(drawer).getByRole('switch', { name: 'Show Bills at risk' }));
    await user.click(within(drawer).getByRole('switch', { name: 'Show Forecast' }));
    await waitFor(() => {
      expect(sectionOrder()).not.toContain('forecast');
    });
    expect(sectionOrder()).toContain('bills');

    await user.click(within(drawer).getByLabelText('Categories in the budget summary'));
    expect(screen.getAllByText('Everyday')[0]).toBeInTheDocument();
    expect(await screen.findByTitle('Old')).toBeInTheDocument();
    await user.click(await screen.findByTitle('Groceries'));
    expect(await screen.findByTestId('summary-Groceries')).toBeInTheDocument();

    await waitFor(() => {
      expect(api.sent('PUT', '/api/settings/dashboard').at(-1)?.body).toMatchObject({ categories: ['food'] });
    });
    expect(api.sent('PUT', '/api/settings/dashboard').at(-1)?.body).toMatchObject({ hidden: ['forecast'] });
    // Dragged: jsdom has no layout to drag in, so the drop is made as dnd-kit would make it.
    act(() => dragEnd.current?.({ active: { id: 'forecast' }, over: { id: 'summary' } }));
    await waitFor(() => {
      expect(rows().slice(0, 2)).toEqual(['section-forecast', 'section-summary']);
    });
    // Dropped where it started, nothing changes.
    const saves = api.sent('PUT', '/api/settings/dashboard').length;
    act(() => dragEnd.current?.({ active: { id: 'forecast' }, over: { id: 'forecast' } }));
    expect(api.sent('PUT', '/api/settings/dashboard')).toHaveLength(saves);

    await user.click(within(drawer).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Customise the home page' })).not.toBeInTheDocument();
    });

    // Opened from the header too.
    await user.click(screen.getByRole('button', { name: 'Customise' }));
    expect(await screen.findByRole('dialog', { name: 'Customise the home page' })).toBeInTheDocument();
  });

  it('waits for the budget before showing the summary', async () => {
    base({
      'GET /api/settings/dashboard': layout({ categories: ['food'] }),
      [`GET /api/budget/${currentMonth()}`]: () => new Promise(() => undefined),
    });
    renderApp('/');
    await waitFor(() => {
      expect(document.querySelector('[data-section="summary"] .ant-skeleton')).not.toBeNull();
    });
  });

  it('opens the customiser along the bottom on a phone', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    base();
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Customise' }));
    await waitFor(() => {
      expect(document.querySelector('.ant-drawer-bottom')).not.toBeNull();
    });
    vi.unstubAllGlobals();
  });
});
