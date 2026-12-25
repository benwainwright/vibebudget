import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { account, choose, mockApi, onPhone, renderApp } from './support/harness.tsx';

type Payment = Record<string, unknown>;
const pay: Payment = {
  recurringId: 'pay',
  name: 'Salary',
  date: '2026-12-27',
  due: '2026-12-27',
  amount: 300_000,
  status: 'due',
  splits: [],
  usual: { amount: 300_000, categoryId: 'income', isSalary: true },
};
const gym: Payment = {
  ...pay,
  recurringId: 'gym',
  name: 'Gym',
  amount: -3500,
  usual: { amount: -3500, categoryId: 'fun', isSalary: false },
};
const early = {
  date: '2026-12-23',
  amount: 440_000,
  splits: [
    { categoryId: 'income', amount: 300_000 },
    { categoryId: 'expenses', amount: 140_000 },
  ],
};
const PATH = '/api/recurring/pay/changes/2026-12-27';
const NOTE = 'Just this once, usually 27 Dec 2026 and £3,000.00: £3,000.00 to Ready to Assign, £1,400.00 to Expenses';

function setup(payment: Payment, extra: Record<string, unknown> = {}) {
  let now = payment;
  return mockApi({
    'GET /api/accounts': [account()],
    'GET /api/categories': {
      groups: [{ id: 'g', name: 'All', sortOrder: 1 }],
      categories: ['Expenses', 'Fun'].map((name, sortOrder) => ({ id: name.toLowerCase(), groupId: 'g', name, sortOrder, hidden: false })),
    },
    'GET /api/dashboard': () => ({
      period: { from: '2026-11-27', to: '2026-12-26', fromPay: true },
      billsAtRisk: [],
      billsDue: [],
      upcoming: [now, gym],
      toCategorise: [],
      recent: [],
      month: '2026-12',
    }),
    'GET /api/recurring': () => [
      {
        id: 'pay',
        name: 'Salary',
        frequency: 'monthly',
        categoryId: 'income',
        query: 'payee = acme',
        sortOrder: 1,
        amount: 300_000,
        anchorDate: '2026-10-27',
        isSalary: true,
        matched: 0,
        lastDate: null,
        lastAmount: null,
        nextDue: now['date'],
        next: now,
      },
      {
        id: 'other',
        name: 'Other',
        frequency: 'monthly',
        categoryId: null,
        query: 'payee = x',
        sortOrder: 2,
        amount: null,
        matched: 0,
        lastDate: null,
        lastAmount: null,
        nextDue: null,
        next: null,
      },
    ],
    [`PUT ${PATH}`]: ({ body }: { body: Payment }) => {
      now = { ...now, ...body };
      return { ok: true };
    },
    [`DELETE ${PATH}`]: () => {
      now = { ...now, date: now['due'], amount: 300_000, splits: [] };
      return { ok: true };
    },
    ...extra,
  });
}

const open = async (path = '/') => {
  const { user } = renderApp(path);
  await user.click(await screen.findByRole('button', { name: /^Change Salary/ }));
  const dialog = await screen.findByRole('dialog', { name: 'Change Salary' });
  const sheet = within(dialog);
  const type = async (label: string, text: string) => {
    await user.clear(sheet.getByLabelText(label));
    if (text) {
      await user.type(sheet.getByLabelText(label), text);
    }
  };
  return { user, dialog, sheet, type, save: () => sheet.getByRole('button', { name: 'Save for this payment' }) };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('changing one payment that’s coming up', () => {
  it('moves it and splits it, with expenses on top of the usual pay', async () => {
    onPhone();
    const api = setup(pay);
    const { user, dialog, sheet, type, save } = await open();
    fireEvent.change(sheet.getByLabelText('Date'), { target: { value: '2026-12-23' } });
    expect(sheet.getByText('Usually 27 Dec 2026')).toBeInTheDocument();
    await user.click(sheet.getByRole('button', { name: /Split it/ }));
    expect(save()).toBeDisabled();
    await type('Part 1 amount', '1400');
    expect(sheet.getByTestId('rest')).toHaveTextContent('£1,600.00');
    await user.click(sheet.getByRole('button', { name: 'On top of the usual: make it £4,400.00' }));
    expect(sheet.getByTestId('rest')).toHaveTextContent('£3,000.00');
    expect(save()).toBeDisabled();
    await choose({ user, container: dialog, label: 'Part 1 goes to', option: 'Expenses' });
    await user.click(save());
    expect(await screen.findByText(NOTE)).toBeInTheDocument();
    expect(api.sent('PUT', PATH)[0]?.body).toEqual(early);
    expect(screen.getByTestId('upcoming')).toHaveTextContent('23 Dec 2026SalarySplit£4,400.00');
  });

  it('says what’s wrong, and takes a part away again', async () => {
    const api = setup(pay);
    const { user, dialog, sheet, type, save } = await open();
    await type('Amount in', 'lots');
    expect(sheet.getByText('Not a number')).toBeInTheDocument();
    expect(save()).toBeDisabled();
    await type('Amount in', '');
    await user.click(sheet.getByRole('button', { name: /Split it/ }));
    expect(sheet.getByText('Enter the whole amount to split it')).toBeInTheDocument();
    await type('Amount in', '100');
    await type('Part 1 amount', 'x');
    expect(sheet.getByText('Not a number')).toBeInTheDocument();
    await type('Part 1 amount', '100');
    expect(sheet.getByText('The parts leave nothing for the rest')).toBeInTheDocument();
    await user.click(sheet.getByRole('button', { name: /Add another part/ }));
    await type('Part 1 amount', '40');
    await choose({ user, container: dialog, label: 'The rest goes to', option: 'Fun' });
    await user.click(sheet.getByRole('button', { name: 'Remove part 2' }));
    await user.click(sheet.getByRole('button', { name: 'Remove part 1' }));
    await type('Amount in', '3000');
    await user.click(save());
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(api.requests.filter((request) => request.method !== 'GET')).toEqual([]);
  });

  it('opens with what you chose, and puts it back as scheduled', async () => {
    const api = setup({ ...pay, ...early });
    const { user, sheet } = await open('/settings/scheduled');
    expect(screen.getByText(NOTE)).toBeInTheDocument();
    expect(sheet.getByLabelText('Part 1 amount')).toHaveValue('1400.00');
    expect(sheet.getByTestId('rest')).toHaveTextContent('Ready to Assign');
    await user.click(sheet.getByRole('button', { name: 'Put back as scheduled' }));
    await waitFor(() => {
      expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
    });
    expect(api.sent('DELETE', PATH)).toHaveLength(1);
  });

  it('takes any amount, going the way the schedule does', async () => {
    const any = { ...pay, amount: null, usual: { amount: null, categoryId: null, isSalary: false } };
    const api = setup(any);
    const { user, type, save } = await open();
    await type('Amount out', '50');
    await user.click(save());
    await waitFor(() => {
      expect(api.sent('PUT', PATH)[0]?.body).toEqual({ date: '2026-12-27', amount: -5000, splits: [] });
    });
    expect(await screen.findByText('Just this once, usually any amount')).toBeInTheDocument();
  });

  it('can be left for any amount, and closed without saving', async () => {
    const api = setup(pay);
    const { user, type, save } = await open();
    await type('Amount in', '');
    await user.click(save());
    await waitFor(() => {
      expect(api.sent('PUT', PATH)[0]?.body).toEqual({ date: '2026-12-27', amount: null, splits: [] });
    });
    await user.click(await screen.findByRole('button', { name: /^Change Salary/ }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(api.sent('PUT', PATH)).toHaveLength(1);
  });

  it('notes only the date when that’s all that changed', async () => {
    setup({ ...pay, date: '2026-12-23' });
    renderApp('/');
    expect(await screen.findByText('Just this once, usually 27 Dec 2026')).toBeInTheDocument();
  });

  it('names no category until the list loads', async () => {
    setup({ ...pay, ...early }, { 'GET /api/categories': { status: 500, body: { error: 'No' } } });
    const { sheet } = await open();
    expect(screen.getByText(/£1,400\.00 to Unknown category/)).toBeInTheDocument();
    expect(sheet.getByLabelText('Part 1 amount')).toHaveValue('1400.00');
  });
});
