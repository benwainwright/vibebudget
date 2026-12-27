import {
  EMPTY_OVERLAY,
  INCOME_CATEGORY_ID,
  type Scenario,
  type ScenarioInput,
  type ScenarioOverlay,
} from '@budget/core';
import { fireEvent, screen, within } from '@testing-library/react';
import { mockApi, renderApp } from './harness.tsx';

export const today = '2026-12-17';

export const schedule = ({
  id,
  amount,
  anchorDate,
  fields = {},
}: {
  id: string;
  amount: number | null;
  anchorDate: string;
  fields?: Record<string, unknown>;
}) => ({
  id,
  name: id,
  amount,
  anchorDate,
  categoryId: null,
  frequency: 'monthly',
  nextDate: null,
  query: `payee = ${id}`,
  sortOrder: 0,
  isSalary: false,
  changes: [],
  ...fields,
});

const category = ({
  id,
  groupId,
  sortOrder,
  hidden = false,
}: {
  id: string;
  groupId: string;
  sortOrder: number;
  hidden?: boolean;
}) => ({
  id: id.toLowerCase(),
  name: id,
  groupId,
  sortOrder,
  hidden,
  potId: null,
});

export const base = {
  today,
  budget: {
    groups: [
      { id: 'g2', name: 'Everyday', sortOrder: 2, potId: null },
      { id: 'g1', name: 'Bills', sortOrder: 1, potId: null },
      { id: 'g3', name: 'Empty', sortOrder: 3, potId: null },
    ],
    categories: [
      category({ id: 'Rent', groupId: 'g1', sortOrder: 1 }),
      category({ id: 'Food', groupId: 'g2', sortOrder: 1 }),
      category({ id: 'Holiday', groupId: 'g2', sortOrder: 1 }),
      category({ id: 'Old', groupId: 'g2', sortOrder: 3, hidden: true }),
    ],
    assignments: [],
    snoozes: [],
    targets: [
      {
        categoryId: 'food',
        month: '2026-12',
        amount: 40_000,
        kind: 'monthly',
        mode: 'refill',
        dueDate: null,
        repeat: true,
        every: 1,
        unit: 'month',
      },
      {
        categoryId: 'old',
        month: '2027-01',
        amount: 1000,
        kind: 'monthly',
        mode: 'refill',
        dueDate: null,
        repeat: true,
        every: 1,
        unit: 'month',
      },
      {
        categoryId: 'holiday',
        month: '2026-12',
        amount: 120_000,
        kind: 'custom',
        mode: 'add',
        dueDate: '2027-11-30',
        repeat: false,
        every: 1,
        unit: 'month',
      },
    ],
    transactions: [],
  },
  recurring: [
    schedule({
      id: 'Salary',
      amount: 250_000,
      anchorDate: '2026-12-28',
      fields: { categoryId: INCOME_CATEGORY_ID, isSalary: true },
    }),
    schedule({
      id: 'Refund',
      amount: 3000,
      anchorDate: '2020-01-01',
      fields: { frequency: 'once' },
    }),
    schedule({
      id: 'Rent bill',
      amount: -100_000,
      anchorDate: '2027-01-01',
      fields: { categoryId: 'rent' },
    }),
    schedule({
      id: 'Deposit',
      amount: -5000,
      anchorDate: '2026-12-10',
      fields: { categoryId: 'rent', frequency: 'once' },
    }),
    schedule({
      id: 'Water',
      amount: null,
      anchorDate: '2027-01-05',
      fields: { categoryId: 'rent' },
    }),
    schedule({ id: 'Loan', amount: -7000, anchorDate: '2027-01-09' }),
  ],
};

const forecast = {
  from: today,
  to: '2027-12-31',
  opening: 0,
  setAside: 0,
  days: [{ date: today, balance: 0, setAside: 0 }],
  events: [],
  months: [],
  lowest: { date: today, balance: 0, setAside: 0 },
  firstShortDay: null,
  firstEmptyDay: null,
  shortPayments: [],
  trend: null,
  funding: {
    to: '2027-12-31',
    balances: true,
    gaps: [],
    trend: { from: '2027-01', to: '2027-12', start: 1000, end: 1000, perMonth: 0 },
  },
};

const dialog = () => screen.getAllByRole('dialog').at(-1) as HTMLElement;

const cell = (name: string) =>
  screen.getByRole('button', { name: (label) => label.startsWith(`${name}: `) });

export function setUp({
  saved = [],
  routes = {},
  path = '/forecast',
}: { saved?: Scenario[]; routes?: Record<string, unknown>; path?: string } = {}) {
  const kept = [...saved];
  const api = mockApi({
    'GET /api/accounts': [],
    'GET /api/reports/forecast': forecast,
    'GET /api/scenarios': () => [...kept],
    'GET /api/scenarios/base': base,
    'POST /api/scenarios': ({ body }: { body: ScenarioInput }) => {
      const made = { id: 'new', ...body };
      kept.push(made);
      return { status: 201, body: made };
    },
    'PUT /api/scenarios/s1': ({ body }: { body: ScenarioInput }) => {
      kept[0] = { id: 's1', ...body };
      return kept[0];
    },
    'DELETE /api/scenarios/s1': () => {
      kept.shift();
      return { ok: true };
    },
    ...routes,
  });
  const { user } = renderApp(path);
  const press = async (name: string | RegExp) =>
    user.click(within(dialog()).getByRole('button', { name }));
  const remove = async (name: string) => {
    await press(`Delete ${name}`);
    await user.click(
      within(await screen.findByRole('tooltip')).getByRole('button', { name: 'Delete' }),
    );
  };
  const typeInto = (label: string, value: string) => {
    fireEvent.change(within(dialog()).getByLabelText(label), { target: { value } });
  };
  const amount = (name: string) => cell(name).textContent;
  return {
    api,
    user,
    dialog,
    press,
    remove,
    fill: typeInto,
    cell,
    amount,
    open: async (name: string) => user.click(cell(name)),
    create: async () => {
      await user.click(await screen.findByRole('button', { name: 'Add scenario' }));
      await screen.findByRole('table', { name: 'What each category needs' });
    },
    saved: (method = 'POST', to = '/api/scenarios') =>
      (api.sent(method, to).at(-1)?.body as ScenarioInput).overlay,
  };
}

export const existing = (overlay: Partial<ScenarioOverlay> = {}): Scenario => ({
  id: 's1',
  name: 'New job',
  overlay: { ...EMPTY_OVERLAY, ...overlay },
});
