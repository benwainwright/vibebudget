import type * as DndCore from '@dnd-kit/core';
import { getCurrentMonth, DASHBOARD_SECTIONS } from '@budget/core';
import { act, screen, waitFor, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { account, mockApi, renderApp } from './support/harness.tsx';

const dragEnd = vi.hoisted(() => ({ current: null as ((event: unknown) => void) | null }));
vi.mock('@dnd-kit/core', async (original) => {
  const real = await original<typeof DndCore>();
  return {
    ...real,
    DndContext: (properties: Parameters<typeof real.DndContext>[0]) => {
      dragEnd.current = (event) => properties.onDragEnd?.(event as never);
      return createElement(real.DndContext, properties);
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
const category = ({
  id,
  groupId,
  name,
  sortOrder = 1,
  hidden = false,
}: {
  id: string;
  groupId: string;
  name: string;
  sortOrder?: number;
  hidden?: boolean;
}) => ({
  id,
  groupId,
  name,
  sortOrder,
  hidden,
  potId: null,
});
const categories = [
  category({ id: 'eat', groupId: 'g1', name: 'Eating out', sortOrder: 2 }),
  category({ id: 'food', groupId: 'g1', name: 'Groceries' }),
  category({ id: 'rent', groupId: 'g2', name: 'Rent' }),
  category({ id: 'old', groupId: 'g1', name: 'Old', sortOrder: 3, hidden: true }),
];
const line = ({ id, name, available, extra = {} }: { id: string; name: string; available: number; extra?: Record<string, unknown> }) => ({
  id,
  name,
  available,
  hidden: false,
  target: null,
  targetFunded: 0,
  ...extra,
});
const budget = {
  month: getCurrentMonth(),
  groups: [
    {
      categories: [
        line({ id: 'food', name: 'Groceries', available: 12_000, extra: { target: 30_000, targetFunded: 20_000 } }),
        line({ id: 'eat', name: 'Eating out', available: -2500 }),
        line({ id: 'old', name: 'Old', available: -100, extra: { hidden: true } }),
        line({ id: 'rent', name: 'Rent', available: 0 }),
      ],
    },
  ],
};
const trend = (perMonth: number) => ({ from: '2027-01', to: '2027-12', start: 100_000, end: 100_000 + perMonth * 11, perMonth });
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
    [`GET /api/budget/${getCurrentMonth()}`]: budget,
    'GET /api/transactions/awaiting': [],
    'GET /api/recurring/suggestions': [],
    'GET /api/reports/forecast': forecast(),
    'GET /api/settings/dashboard': layout(),
    ...extra,
    ...(extra['GET /api/settings/dashboard'] !== undefined && {
      'GET /api/settings/dashboard': () => saved ?? extra['GET /api/settings/dashboard'],
    }),
    'PUT /api/settings/dashboard': ({ body }: { body: unknown }) => (saved = body),
  });
};
const sectionOrder = () => [...document.querySelectorAll<HTMLElement>('[data-section]')].map((element) => element.dataset['section']);

afterEach(() => {
  localStorage.clear();
});

describe('the home page’s sections', () => {
  it('warns of overspent categories, says whether the forecast drops below zero, and links to it', async () => {
    base();
    renderApp('/');
    const over = await screen.findByTestId('overspent');
    expect(over).toHaveTextContent('Eating out£25.00 over');
    expect(over).toHaveTextContent('Old£1.00 over');
    expect(within(over).getByRole('link', { name: 'Cover Eating out' })).toHaveAttribute('href', expect.stringMatching(/^\/cover\//));
    expect(within(over).queryByRole('link', { name: 'Cover it in the budget' })).not.toBeInTheDocument();
    const summary = await screen.findByTestId('forecast-summary');
    expect(summary).toHaveTextContent(
      'The budget balancesEvery target and payment in the next 12 months is funded, up to 31 Dec 2027, and the lowest you’d have on hand each month is holding steady.',
    );
    expect(summary).toHaveTextContent('At its lowest, on 1 Mar 2027, you’d have £42.00.');
    expect(within(summary).getByRole('link', { name: 'Go to Forecast' })).toHaveAttribute('href', '/forecast?months=12');
  });

  it('says when money runs out, and leaves out the overspent card when nothing is', async () => {
    const api = base({
      'GET /api/reports/forecast': forecast({
        firstShortDay: '2027-01-20',
        firstEmptyDay: '2027-02-01',
        lowest: { date: '2027-02-03', balance: -500, setAside: 0 },
      }),
      [`GET /api/budget/${getCurrentMonth()}`]: {
        ...budget,
        groups: [{ categories: [line({ id: 'food', name: 'Groceries', available: 100 })] }],
      },
      'GET /api/settings/dashboard': layout({ categories: ['food'] }),
    });
    renderApp('/');
    expect(await screen.findByText('Money runs out on 1 Feb 2027')).toBeInTheDocument();
    expect(screen.getByText('You’d be using money set aside for longer targets from 20 Jan 2027.')).toBeInTheDocument();
    expect(await screen.findByTestId('summary-Groceries')).toBeInTheDocument();
    expect(document.querySelector('[data-section="overspent"]')).toBeEmptyDOMElement();
    expect(api.sent('GET', '/api/reports/forecast')[0]?.query.toString()).toBe('months=12');
  });

  it('says when bills would need money set aside for longer targets', async () => {
    base({
      'GET /api/reports/forecast': forecast({
        firstShortDay: '2027-02-01',
        lowest: { date: '2027-02-03', balance: -500, setAside: 90_000 },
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
    expect(screen.getByTestId('forecast-summary')).toHaveTextContent('you’d be £5.00 short, and £900.00 set aside for longer targets.');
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
      [`GET /api/budget/${getCurrentMonth()}`]: { status: 500, body: { error: 'Budget failed' } },
      'GET /api/settings/dashboard': layout({ categories: ['food'] }),
    });
    renderApp('/');
    expect(await screen.findByText('Couldn’t load the forecast')).toBeInTheDocument();
    expect(await screen.findAllByText('Couldn’t load your budget')).not.toHaveLength(0);
  });

  it('shows the categories chosen for the budget summary, and asks for some when there are none', async () => {
    base({ 'GET /api/settings/dashboard': layout({ categories: ['rent', 'gone', 'food'] }) });
    renderApp('/');
    const summary = await screen.findByTestId('budget-summary');
    expect([...summary.querySelectorAll('[data-testid^="summary-"]')].map((row) => row.textContent)).toEqual([
      'Rent£0.00',
      'Groceries£200.00 of £300.00 target£120.00',
    ]);
    const card = within(document.querySelector<HTMLElement>('[data-section="summary"]')!);
    expect(card.getByRole('link', { name: 'Go to Budget' })).toHaveAttribute('href', '/budget');
  });

  it('warns of categories running out early, and says how those in the budget summary are doing', async () => {
    const pace = { left: 17_200, isAfterBills: false, perDay: 905, short: 12_600, runsOutOn: `${getCurrentMonth()}-23` };
    const paces = [
      { ...pace, categoryId: 'food', name: 'Groceries' },
      { ...pace, categoryId: 'rent', name: 'Rent', isAfterBills: true },
      { ...pace, categoryId: 'old', name: 'Old', short: 0, runsOutOn: null },
    ];
    base({ 'GET /api/dashboard': { ...dashboard, paces }, 'GET /api/settings/dashboard': layout({ categories: ['food', 'old', 'eat'] }) });
    renderApp('/');
    const card = within(await screen.findByTestId('running-out'));
    expect(screen.getByRole('heading', { name: 'Running out early' })).toBeInTheDocument();
    expect(card.getAllByRole('listitem')).toHaveLength(2);
    expect(card.getByTestId('running-out-Groceries')).toHaveTextContent(
      /^GroceriesCoverLikely to run out around 23 \w+£172\.00 left\. £9\.05 a day would last the month\.$/u,
    );
    expect(card.getByTestId('running-out-Rent')).toHaveTextContent('£172.00 left after bills.');
    expect(card.getByRole('link', { name: 'Cover Groceries' })).toHaveAttribute('href', '/cover/food');
    expect(card.getByRole('link', { name: 'Groceries' })).toHaveAttribute('href', expect.stringMatching(/^\/transactions\?/u));
    expect(await screen.findByTestId('summary-Groceries')).toHaveTextContent('Likely to run out around 23');
    expect(screen.getByTestId('summary-Old')).toHaveTextContent('On track');
    expect(screen.getByTestId('summary-Eating out')).toHaveTextContent(/^Eating out-£25\.00$/u);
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

    await user.click(screen.getByRole('button', { name: 'Choose categories' }));
    const drawer = await screen.findByRole('dialog', { name: 'Customise the home page' });
    const rows = () =>
      within(drawer)
        .getAllByTestId(/^section-/)
        .map((row) => row.dataset['testid']);
    expect(rows()[0]).toBe('section-summary');
    expect(within(drawer).getByRole('switch', { name: 'Show Bills at risk' })).not.toBeChecked();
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
    act(() => dragEnd.current?.({ active: { id: 'forecast' }, over: { id: 'summary' } }));
    await waitFor(() => {
      expect(rows().slice(0, 2)).toEqual(['section-forecast', 'section-summary']);
    });
    const saves = api.sent('PUT', '/api/settings/dashboard').length;
    act(() => dragEnd.current?.({ active: { id: 'forecast' }, over: { id: 'forecast' } }));
    expect(api.sent('PUT', '/api/settings/dashboard')).toHaveLength(saves);

    await user.click(within(drawer).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Customise the home page' })).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Customise' }));
    expect(await screen.findByRole('dialog', { name: 'Customise the home page' })).toBeInTheDocument();
  });

  it('lists the sections in the order the page shows them, and moves one from there', async () => {
    const api = base({ 'GET /api/settings/dashboard': layout({ hidden: ['bills'] }) });
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Customise' }));
    const drawer = await screen.findByRole('dialog', { name: 'Customise the home page' });
    const listed = () =>
      within(drawer)
        .getAllByTestId(/^section-/)
        .map((row) => row.dataset['testid']?.replace('section-', ''));
    const shownFirst = ['uncategorised', 'upcoming', 'waiting'];
    expect(listed().slice(0, 3)).toEqual(shownFirst);
    expect(sectionOrder().slice(0, 3)).toEqual(shownFirst);

    await user.click(within(drawer).getByRole('switch', { name: 'Show Bills at risk' }));
    await waitFor(() => {
      expect(api.sent('PUT', '/api/settings/dashboard').at(-1)?.body).toEqual(layout());
    });
    within(drawer).getByRole('button', { name: 'Move Coming up' }).focus();
    await user.keyboard('{ArrowUp}');
    const arranged = ['upcoming', 'uncategorised', 'waiting'];
    await waitFor(() => {
      expect(sectionOrder().slice(0, 3)).toEqual(arranged);
    });
    expect(listed().slice(0, 3)).toEqual(arranged);
    expect(sectionOrder().at(-1)).toBe('accounts');
  });

  it('waits for the budget before showing the summary', async () => {
    base({
      'GET /api/settings/dashboard': layout({ categories: ['food'] }),
      [`GET /api/budget/${getCurrentMonth()}`]: () => new Promise(() => undefined),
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
