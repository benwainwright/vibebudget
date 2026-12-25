import {
  EMPTY_OVERLAY,
  INCOME_CATEGORY_ID,
  type RecurringTransaction,
  type Scenario,
  type ScenarioInput,
  type ScenarioOverlay,
} from '@budget/core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { standIn } from '../src/pages/ForecastPage/scenario/scenario.ts';
import { closeDialog, choose, mockApi, onPhone, renderApp } from './harness.tsx';

afterEach(() => vi.unstubAllGlobals());

const today = '2026-12-17';
const schedule = ({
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
const category = ({ id, groupId, sortOrder, hidden = false }: { id: string; groupId: string; sortOrder: number; hidden?: boolean }) => ({
  id: id.toLowerCase(),
  name: id,
  groupId,
  sortOrder,
  hidden,
  potId: null,
});
const base = {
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
    schedule({ id: 'Salary', amount: 250_000, anchorDate: '2026-12-28', fields: { categoryId: INCOME_CATEGORY_ID, isSalary: true } }),
    schedule({ id: 'Refund', amount: 3000, anchorDate: '2020-01-01', fields: { frequency: 'once' } }),
    schedule({ id: 'Rent bill', amount: -100_000, anchorDate: '2027-01-01', fields: { categoryId: 'rent' } }),
    schedule({ id: 'Deposit', amount: -5000, anchorDate: '2026-12-10', fields: { categoryId: 'rent', frequency: 'once' } }),
    schedule({ id: 'Water', amount: null, anchorDate: '2027-01-05', fields: { categoryId: 'rent' } }),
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
  funding: { to: '2027-12-31', balances: true, gaps: [], trend: { from: '2027-01', to: '2027-12', start: 1000, end: 1000, perMonth: 0 } },
};

const dialog = () => screen.getAllByRole('dialog').at(-1) as HTMLElement;

const cell = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}: `) });

function setUp({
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
  const press = async (name: string | RegExp) => user.click(within(dialog()).getByRole('button', { name }));
  const fillField = (label: string, value: string) => fireEvent.change(within(dialog()).getByLabelText(label), { target: { value } });
  const amount = (name: string) => cell(name).textContent;
  return {
    api,
    user,
    dialog,
    press,
    fill: fillField,
    cell,
    amount,
    open: async (name: string) => user.click(cell(name)),
    create: async () => {
      await user.click(await screen.findByRole('button', { name: 'Create scenario' }));
      await screen.findByRole('table', { name: 'What each category needs' });
    },
    saved: (method = 'POST', to = '/api/scenarios') => (api.sent(method, to).at(-1)?.body as ScenarioInput).overlay,
  };
}
const existing = (overlay: Partial<ScenarioOverlay> = {}): Scenario => ({
  id: 's1',
  name: 'New job',
  overlay: { ...EMPTY_OVERLAY, ...overlay },
});

describe('scenarios', () => {
  it('has the forecast on a page of its own, and still opens it from its old address', async () => {
    const { api } = setUp({ saved: [], routes: {}, path: '/reports?tab=forecast&months=3' });
    expect(await screen.findByRole('heading', { name: 'Forecast' })).toBeInTheDocument();
    expect(await screen.findByText('The budget balances')).toBeInTheDocument();
    expect(api.sent('GET', '/api/reports/forecast')[0]?.query.toString()).toBe('months=3');
    expect(screen.getByRole('link', { name: 'Forecast' })).toHaveAttribute('href', '/forecast');
    expect(screen.queryByLabelText('Forecast of')).not.toBeInTheDocument();
  });

  it('forecasts a scenario instead of the budget, and goes back', async () => {
    const { api, user } = setUp({ saved: [existing()], routes: {}, path: '/forecast?scenario=s1' });
    expect(await screen.findByText('“New job” balances')).toBeInTheDocument();
    expect(screen.getByText('This is the scenario “New job”, not your real budget.')).toBeInTheDocument();
    const asked = () => api.sent('GET', '/api/reports/forecast').map((request) => request.query.toString());
    expect(asked()).toEqual(['months=12&scenario=s1']);
    await choose({ user, container: document.body, label: 'Forecast of', option: 'Your budget' });
    expect(await screen.findByText('The budget balances')).toBeInTheDocument();
    expect(asked().at(-1)).toBe('months=12');
    await choose({ user, container: document.body, label: 'Forecast of', option: 'New job' });
    expect(await screen.findByText('“New job” balances')).toBeInTheDocument();
  });

  it('says when scenarios can’t be read, and still forecasts the budget', async () => {
    const { create, fill, press } = setUp({ saved: [], routes: { 'GET /api/scenarios': { status: 500, body: { error: 'Oh no' } } } });
    expect(await screen.findByText('Scenarios couldn’t be read: Oh no')).toBeInTheDocument();
    expect(await screen.findByText('The budget balances')).toBeInTheDocument();
    await create();
    fill('Name', 'New job');
    await press('Save scenario');
    expect(await screen.findByText('“New job” balances')).toBeInTheDocument();
  });

  it('shows what each category needs each month, for as many months as you like', async () => {
    const { create, amount, fill, user, cell } = setUp();
    await create();
    const table = screen.getByRole('table', { name: 'What each category needs' });
    expect(within(table).getAllByRole('columnheader', { name: /\d\d$/ })).toHaveLength(12);
    expect(amount('Rent, January 2027')).toBe('£1,000');
    expect(amount('Rent, December 2026')).toBe('£50');
    expect(amount('Food, January 2027')).toBe('£400');
    expect(amount('Holiday, January 2027')).toBe('£100');
    expect(amount('Old, January 2027')).toBe('£10');
    expect(amount('No category, January 2027')).toBe('£70');
    expect(amount('No category, December 2026')).toBe('–');
    expect(
      within(table)
        .getAllByRole('button', { expanded: true })
        .map((group) => group.textContent),
    ).toEqual(['Bills', 'Everyday']);
    expect(within(table).getByRole('row', { name: /^Left over £1,950.00 £920.00/ })).toBeInTheDocument();
    fill('Months', '3');
    expect(within(table).getAllByRole('columnheader', { name: /\d\d$/ })).toHaveLength(3);
    const everyday = within(table).getByRole('button', { name: 'Everyday' });
    await user.click(everyday);
    expect(screen.queryByRole('button', { name: /^Food, / })).not.toBeInTheDocument();
    await user.click(everyday);
    expect(cell('Food, January 2027')).toBeInTheDocument();
  });

  it('sets targets, just for a month or from it on, and puts them back', async () => {
    const { create, open, press, fill, amount, dialog, user, saved } = setUp();
    await create();
    await open('Food, February 2027');
    expect(dialog()).toHaveTextContent('Needs £400.00 in February 2027.');
    expect(dialog()).toHaveTextContent('As in your budget');
    await press('Change target');
    fill('I need', '450');
    await user.click(within(dialog()).getByLabelText('Just February 2027'));
    await press('Save target');
    expect(dialog()).toHaveTextContent('Changed in this scenario from February 2027 to February 2027');
    await closeDialog(user);
    expect([amount('Food, January 2027'), amount('Food, February 2027'), amount('Food, March 2027')]).toEqual(['£400', '£450', '£400']);
    expect(screen.getByRole('button', { name: 'Food, February 2027: £450.00, £400.00 in your budget' })).toBeInTheDocument();

    await open('Food, February 2027');
    await press('Put the target back');
    expect(dialog()).toHaveTextContent('Needs £400.00');
    await press('Change target');
    await press('Snooze in February 2027');
    expect(dialog()).toHaveTextContent('snoozed this month');
    await closeDialog(user);
    expect(amount('Food, February 2027')).toBe('£0');

    await open('Food, May 2027');
    await press('Change target');
    await press('Delete');
    expect(dialog()).toHaveTextContent('No target');
    await closeDialog(user);
    expect([amount('Food, April 2027'), amount('Food, May 2027')]).toEqual(['£400', '–']);

    await open('Rent, March 2027');
    await press('Set target');
    await user.click(within(dialog()).getByText('Yearly'));
    expect(within(dialog()).queryByLabelText('Just March 2027')).not.toBeInTheDocument();
    fill('I need', '1200');
    fill('By', '2028-02-28');
    await press('Save target');
    expect(dialog()).toHaveTextContent('£100.00 this month');
    await press('Change target');
    await press('Cancel');
    await press('Change target');
    await closeDialog(user);
    await closeDialog(user);

    fill('Name', ' Cheaper food ');
    await press('Save scenario');
    await waitFor(() => {
      expect(saved().targets.map((target) => [target.categoryId, target.month, target.amount])).toEqual([
        ['rent', '2027-03', 120_000],
        ['food', '2027-05', null],
      ]);
    });
    expect(saved().snoozes).toEqual([{ categoryId: 'food', month: '2027-02', snoozed: true }]);
  });

  it('changes a repeating custom target for one month', async () => {
    const { create, open, press, fill, amount, dialog, user } = setUp();
    await create();
    await open('Food, February 2027');
    await press('Change target');
    await user.click(within(dialog()).getByText('Custom'));
    fill('Amount', '10');
    fill('Due on', '2027-02-05');
    await user.click(within(dialog()).getByLabelText('Just February 2027'));
    await press('Save target');
    await closeDialog(user);
    expect([amount('Food, February 2027'), amount('Food, March 2027')]).toEqual(['£10', '£400']);
  });

  it('adds payments, changes them and takes them away, saying what is still to fill in', async () => {
    const { create, open, press, fill, amount, dialog, user, saved } = setUp();
    await create();
    await open('Food, February 2027');
    expect(dialog()).toHaveTextContent('None this month.');
    await press('Recurring payment');
    expect(dialog()).toHaveTextContent('Paid on top of the target, £400.00 by the last day of each month.');
    await press('Save payment');
    expect(dialog()).toHaveTextContent('Give it a name');
    fill('Name', 'Dog food');
    await press('Save payment');
    expect(dialog()).toHaveTextContent('Enter an amount');
    fill('Amount', 'lots');
    await press('Save payment');
    expect(dialog()).toHaveTextContent('Enter an amount');
    fill('Amount', '40');
    fill('First payment', '');
    await press('Save payment');
    expect(dialog()).toHaveTextContent('Choose a date');
    fill('First payment', '2027-02-10');
    fill('Ends (optional)', '2027-02-01');
    await press('Save payment');
    expect(dialog()).toHaveTextContent('It must end after the first payment');
    fill('Ends (optional)', '2027-03-31');
    await press('Save payment');
    expect(screen.getByTestId('payment-Dog food')).toHaveTextContent('Monthly · 10 Feb · only in this scenario');
    await press('One-off payment');
    await press('Cancel');
    await press('One-off payment');
    fill('Name', 'Bowl');
    fill('Amount', '15');
    fill('Date', '2026-12-01');
    await press('Save payment');
    expect(dialog()).toHaveTextContent('Scenarios start from today');
    fill('Date', '2027-02-20');
    await press('Save payment');
    expect(dialog()).toHaveTextContent('Needs £455.00');
    await press('Change Bowl');
    fill('Amount', '25');
    await press('Save payment');
    await closeDialog(user);
    expect(['January', 'February', 'March', 'April'].map((month) => amount(`Food, ${month} 2027`))).toEqual([
      '£400',
      '£465',
      '£440',
      '£400',
    ]);
    await open('Food, February 2027');
    await press('Change Dog food');
    await closeDialog(user);
    await press('Remove Bowl');
    await closeDialog(user);

    await open('Holiday, May 2027');
    await press('One-off payment');
    fill('Name', 'Flights');
    fill('Amount', '300');
    await user.click(within(dialog()).getByLabelText('Pay it with what the target saves up'));
    await press('Save payment');
    await closeDialog(user);
    expect(amount('Holiday, May 2027')).toBe('£100');

    await open('No category, May 2027');
    expect(dialog()).not.toHaveTextContent('Target');
    await press('One-off payment');
    fill('Name', 'Fine');
    fill('Amount', '60');
    await press('Save payment');
    expect(dialog()).toHaveTextContent('Needs £130.00');
    await closeDialog(user);

    await press('Save scenario');
    expect(await screen.findByText('Give the scenario a name')).toBeInTheDocument();
    fill('Name', 'Dog');
    await press('Save scenario');
    expect(await screen.findByText('“Dog” balances')).toBeInTheDocument();
    expect(saved().payments).toMatchObject([
      { name: 'Dog food', amount: -4000, until: '2027-03-31', categoryId: 'food' },
      { name: 'Flights', amount: -30_000, frequency: 'once', date: '2027-05-01', categoryId: 'holiday', fromTarget: true },
      { name: 'Fine', amount: -6000, categoryId: null },
    ]);
  });

  it('changes the budget’s own payments from a month on, and puts them back', async () => {
    const { create, open, press, fill, amount, dialog, user } = setUp();
    await create();
    await open('Rent, March 2027');
    expect(screen.getByTestId('payment-Water')).toHaveTextContent('Any amount');
    await press('Change Rent bill');
    expect(dialog()).toHaveTextContent('Takes the place of your real Rent bill from the first payment below.');
    fill('Amount', '1200');
    await press('Save payment');
    expect(screen.getByTestId('payment-Rent bill')).toHaveTextContent('Monthly · 1 Mar · changed');
    await press('Change Rent bill');
    await press('Save payment');
    await closeDialog(user);
    expect([amount('Rent, February 2027'), amount('Rent, March 2027')]).toEqual(['£1,000', '£1,200']);
    await open('Rent, February 2027');
    expect(screen.getByTestId('payment-Rent bill')).toHaveTextContent('stops or changes later');
    await press('Put Rent bill back');
    expect(screen.getByTestId('payment-Rent bill')).toHaveTextContent('Monthly · 1 Feb-£1,000.00');
    await press('Change Water');
    expect(within(dialog()).getByLabelText('Amount')).toHaveValue('');
    await press('Cancel');
    await press('Remove Rent bill');
    expect(screen.getByTestId('payment-Rent bill')).toHaveTextContent('removed');
    expect(dialog()).toHaveTextContent('Needs £0.00');
    await closeDialog(user);
    expect([amount('Rent, January 2027'), amount('Rent, February 2027')]).toEqual(['£1,000', '–']);
    await open('Rent, December 2026');
    expect(screen.queryByRole('button', { name: 'Change Deposit' })).not.toBeInTheDocument();
  });

  it('changes a one-off payment of the budget’s', async () => {
    const boiler = schedule({ id: 'Boiler', amount: -20_000, anchorDate: '2027-02-03', fields: { categoryId: 'rent', frequency: 'once' } });
    const { create, open, press, fill, dialog } = setUp({
      saved: [],
      routes: {
        'GET /api/scenarios/base': { ...base, recurring: [...base.recurring, boiler] },
      },
    });
    await create();
    await open('Rent, February 2027');
    await press('Change Boiler');
    expect(dialog()).not.toHaveTextContent('Takes the place');
    fill('Date', '2027-02-23');
    await press('Save payment');
    expect(screen.getByTestId('payment-Boiler')).toHaveTextContent('One-off · 23 Feb · changed');
  });

  it('adds income, changes it and takes it away', async () => {
    const { create, press, fill, dialog, user, saved } = setUp();
    await create();
    expect(screen.getByTestId('income-Salary')).toHaveTextContent('Salary £2,500.00Monthly, next on 28 Dec 2026');
    expect(screen.queryByTestId('income-Refund')).not.toBeInTheDocument();
    await press('Change Salary');
    fill('Amount', '2800');
    fill('First payment', '2027-04-28');
    await press('Save income');
    const salaries = () => screen.getAllByTestId('income-Salary').map((each) => each.textContent);
    expect(salaries()).toEqual(['Salary £2,500.00Monthly, until 1 Apr 2027', 'Salary £2,800.00Monthly, from 28 Apr 2027']);
    const raise = within(screen.getAllByTestId('income-Salary')[1] as HTMLElement);
    await user.click(raise.getByRole('button', { name: 'Change Salary' }));
    fill('First payment', '2026-12-01');
    await press('Save income');
    expect(salaries()).toEqual(['Salary £2,800.00Monthly, from 1 Jan 2027']);
    await press('Change Salary');
    expect(dialog()).toHaveTextContent('Only counts from today, 17 Dec 2026');
    await press('Cancel');
    await press('Remove Salary');
    expect(salaries()).toEqual(['Salary £2,500.00Removed']);
    await press('Put Salary back');
    await press('Remove Salary');
    await press('Add income');
    fill('Name', 'Lodger');
    fill('Amount', '500');
    await user.click(within(dialog()).getByLabelText('This is my salary'));
    await choose({ user, container: dialog(), label: 'How often', option: 'Custom' });
    await press('Save income');
    expect(screen.getByTestId('income-Lodger')).toHaveTextContent('£500.00Every month, from 17 Dec 2026');
    await press('Add income');
    fill('Name', 'Old thing');
    fill('Amount', '5');
    fill('First payment', '2026-10-01');
    fill('Ends (optional)', '2026-11-01');
    await press('Save income');
    expect(screen.getByTestId('income-Old thing')).toHaveTextContent('Nothing more to come');
    await press('Remove Old thing');
    fill('Name', 'Lodger');
    await press('Save scenario');
    await waitFor(() => {
      expect(saved()).toMatchObject({
        payments: [{ name: 'Lodger', amount: 50_000, categoryId: INCOME_CATEGORY_ID, isSalary: true, frequency: 'every 1 months' }],
        stopped: [{ recurringId: 'Salary' }],
      });
    });
  });

  it('puts changed income back, and says when there is none', async () => {
    const raise = { id: 'p', name: 'Pay', amount: 1, frequency: 'monthly' as const, date: '2027-04-28', until: null, categoryId: null };
    const { user, press } = setUp({
      saved: [
        existing({
          payments: [{ ...raise, isSalary: true, fromTarget: false, recurringId: 'Salary' }],
          stopped: [{ recurringId: 'Salary', from: '2027-04-01' }],
        }),
      ],
      routes: {
        'GET /api/scenarios/base': {
          ...base,
          recurring: [schedule({ id: 'Salary', amount: null, anchorDate: '2026-12-28', fields: { isSalary: true } })],
        },
      },
      path: '/forecast?scenario=s1',
    });
    await user.click(await screen.findByRole('button', { name: 'Edit scenario' }));
    await user.click(within(await screen.findByTestId('income-Pay')).getByRole('button', { name: 'Put Pay back' }));
    expect(screen.queryByTestId('income-Pay')).not.toBeInTheDocument();
    expect(screen.getByTestId('income-Salary')).toHaveTextContent('any amount');
    await press('Remove Salary');
  });

  it('works without any income, and with a payment whose schedule has since gone', async () => {
    const orphan = {
      name: 'Orphan',
      frequency: 'monthly' as const,
      date: '2027-02-01',
      until: null,
      isSalary: false,
      fromTarget: false,
      recurringId: 'gone',
    };
    const { user, press, open, fill } = setUp({
      saved: [
        existing({
          payments: [
            { ...orphan, id: 'a', amount: -100, categoryId: 'rent' },
            { ...orphan, id: 'b', name: 'Perk', amount: 100, categoryId: null },
          ],
        }),
      ],
      routes: { 'GET /api/scenarios/base': { ...base, recurring: [] } },
      path: '/forecast?scenario=s1',
    });
    await user.click(await screen.findByRole('button', { name: 'Edit scenario' }));
    await screen.findByTestId('income-Perk');
    await press('Change Perk');
    await press('Cancel');
    await press('Remove Perk');
    expect(screen.getByText('No income is scheduled.')).toBeInTheDocument();
    await open('Rent, February 2027');
    await press('Change Orphan');
    fill('Amount', '2');
    await press('Save payment');
    expect(screen.getByTestId('payment-Orphan')).toHaveTextContent('-£2.00');
  });

  it('asks before leaving changes unsaved', async () => {
    const { create, press, fill, user, dialog } = setUp();
    await create();
    await press('Cancel');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await create();
    fill('Name', 'Something');
    await closeDialog(user);
    expect(dialog()).toHaveTextContent('Leave without saving?');
    await press('Keep editing');
    await press('Cancel');
    await press('Leave');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await create();
    expect(screen.getByLabelText('Name')).toHaveValue('');
    await closeDialog(user);
    expect(screen.queryByText('Leave without saving?')).not.toBeInTheDocument();
  });

  it('edits a scenario, and deletes it', async () => {
    const { api, user, press, fill, dialog } = setUp({ saved: [existing()], routes: {}, path: '/forecast?scenario=s1' });
    await user.click(await screen.findByRole('button', { name: 'Edit scenario' }));
    await screen.findByRole('table', { name: 'What each category needs' });
    fill('Name', 'Better job');
    await press('Save scenario');
    expect(await screen.findByText('“Better job” balances')).toBeInTheDocument();
    expect(api.sent('PUT', '/api/scenarios/s1')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Edit scenario' }));
    await screen.findByRole('table', { name: 'What each category needs' });
    await press('Delete');
    await press('Keep');
    await press('Delete');
    expect(dialog()).toHaveTextContent('Your real budget stays as it is.');
    await press('Delete');
    expect(await screen.findByText('The budget balances')).toBeInTheDocument();
    expect(screen.queryByLabelText('Forecast of')).not.toBeInTheDocument();
  });

  it('says when the budget can’t be read, or a scenario can’t be saved or deleted', async () => {
    const no = { status: 500, body: { error: 'Database is down' } };
    const { user, press } = setUp({
      saved: [existing()],
      routes: { 'PUT /api/scenarios/s1': no, 'DELETE /api/scenarios/s1': no },
      path: '/forecast?scenario=s1',
    });
    await user.click(await screen.findByRole('button', { name: 'Edit scenario' }));
    await screen.findByRole('table', { name: 'What each category needs' });
    await press('Save scenario');
    expect(await screen.findByText('Database is down')).toBeInTheDocument();
    await press('Delete');
    await press('Delete');
    await waitFor(() => {
      expect(screen.getAllByText('Database is down').length).toBeGreaterThan(1);
    });
    expect(screen.getByRole('table', { name: 'What each category needs' })).toBeInTheDocument();
  });

  it('says when the budget it is laid over can’t be read', async () => {
    const { user } = setUp({ saved: [], routes: { 'GET /api/scenarios/base': { status: 500, body: { error: 'Database is down' } } } });
    await user.click(await screen.findByRole('button', { name: 'Create scenario' }));
    expect(await screen.findByText('The budget couldn’t be read: Database is down')).toBeInTheDocument();
  });

  it('shows a month at a time on a phone', async () => {
    onPhone();
    const { create, user, amount, dialog } = setUp();
    await create();
    const table = screen.getByRole('table', { name: 'What each category needs' });
    expect(within(table).getAllByRole('columnheader', { name: /\d\d$/ })).toHaveLength(1);
    expect(screen.queryByLabelText('Months')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Month before' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Month after' }));
    expect(amount('Rent, January 2027')).toBe('£1,000');
    await user.click(screen.getByRole('button', { name: 'Month before' }));
    await choose({ user, container: dialog(), label: 'Month', option: 'April 2027' });
    expect(amount('Food, April 2027')).toBe('£400');
  });
});

it('starts what stands in for a payment moved just once from its usual day', () => {
  const rent = schedule({ id: 'Rent bill', amount: -100_000, anchorDate: '2026-12-28' }) as unknown as RecurringTransaction;
  const from = ({ due, date, fields = {} }: { due: string; date: string; fields?: Partial<RecurringTransaction> }) =>
    standIn({ schedule: { ...rent, ...fields }, paymentChange: { due, date, amount: -100_000, splits: [] }, today }).date;
  expect(from({ due: '2026-12-28', date: '2026-12-28' })).toBe('2026-12-28');
  expect(from({ due: '2026-12-28', date: '2026-12-30' })).toBe('2026-12-28');
  expect(from({ due: '2026-12-17', date: '2026-12-30' })).toBe('2026-12-17');
  expect(from({ due: '2026-12-16', date: '2026-12-30' })).toBe('2026-12-30');
  expect(from({ due: '2026-12-28', date: '2027-01-02' })).toBe('2027-01-02');
  expect(from({ due: '2026-12-28', date: '2026-12-30', fields: { frequency: 'once' } })).toBe('2026-12-30');
});
