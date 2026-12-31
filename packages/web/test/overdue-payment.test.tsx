import { formatDate } from '#src/lib/format.ts';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { account, mockApi, onPhone, renderApp } from './support/harness.tsx';

const gym = {
  recurringId: 'gym',
  name: 'Gym',
  date: '2026-12-10',
  amount: -3500 as number | null,
  status: 'late',
  due: '2026-12-10',
  splits: [],
  usual: { amount: -3500, categoryId: null, isSalary: false },
};
const nextGym = { ...gym, date: '2026-12-17', due: '2026-12-17', status: 'due' };
const option = ({ id, payee, amount }: { id: string; payee: string; amount: number }) => ({
  id,
  accountId: 'acc-1',
  date: '2026-12-12',
  amount,
  payee,
  memo: '',
  splits: [],
  tags: [],
});
const PATH = '/api/recurring/gym/payments/2026-12-10';

function setup({ extra = {}, payment = gym }: { extra?: Record<string, unknown>; payment?: typeof gym } = {}) {
  let isSettled = false;
  return mockApi({
    'GET /api/accounts': [account({ name: 'Current' })],
    'GET /api/dashboard': () => ({
      period: { from: '2026-11-28', to: '2026-12-27', fromPay: true },
      billsAtRisk: [],
      billsDue: [],
      upcoming: isSettled ? [nextGym] : [payment, nextGym],
      toCategorise: [],
      recent: [],
      month: '2026-12',
    }),
    [`GET ${PATH}/options`]: [option({ id: 't1', payee: 'PURE GYM', amount: -3700 }), option({ id: 't2', payee: 'Coffee', amount: -300 })],
    [`DELETE ${PATH}`]: { ok: true },
    [`POST ${PATH}`]: () => {
      isSettled = true;
      return { ok: true };
    },
    ...extra,
  });
}

const open = async () => {
  const { user } = renderApp('/');
  await user.click(await screen.findByRole('button', { name: /match or dismiss/ }));
  return { user, drawer: await screen.findByRole('dialog', { name: 'Gym is overdue' }) };
};

describe('an overdue payment on the home page', () => {
  it('is dismissed, leaving the next one', async () => {
    const api = setup();
    const { user, drawer } = await open();
    expect(drawer).toHaveTextContent(`-£35.00 was due on ${formatDate('2026-12-10')}`);
    await user.click(within(drawer).getByRole('button', { name: 'Dismiss, it isn’t coming' }));
    await waitFor(() => {
      expect(screen.queryByText('Overdue')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('upcoming')).toHaveTextContent(`${formatDate('2026-12-17')}Gym`);
    expect(await screen.findByText(`Dismissed Gym, due ${formatDate('2026-12-10')}`, { exact: false })).toBeInTheDocument();
    expect(api.sent('POST', PATH)[0]?.body).toEqual({ transactionId: null });
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => {
      expect(api.sent('DELETE', PATH)).toHaveLength(1);
    });
  });

  it('is matched to a transaction, found by payee or amount', async () => {
    const api = setup();
    const { user, drawer } = await open();
    expect(await within(drawer).findByTestId('option-PURE GYM')).toHaveTextContent(`${formatDate('2026-12-12')} · Current`);
    const search = within(drawer).getByRole('textbox', { name: 'Search transactions' });
    await user.type(search, 'nothing');
    expect(within(drawer).getByText('No transactions match “nothing”.')).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, '37.00');
    expect(within(drawer).queryByTestId('option-Coffee')).not.toBeInTheDocument();
    await user.click(within(drawer).getByTestId('option-PURE GYM'));
    expect(await screen.findByText(`Matched Gym, due ${formatDate('2026-12-10')}`, { exact: false })).toBeInTheDocument();
    expect(api.sent('POST', PATH)[0]?.body).toEqual({ transactionId: 't1' });
  });

  it('finds an amount in the thousands typed with or without its comma', async () => {
    setup({ extra: { [`GET ${PATH}/options`]: [option({ id: 't1', payee: 'Rent', amount: -120_000 })] } });
    const { user, drawer } = await open();
    const search = within(drawer).getByRole('textbox', { name: 'Search transactions' });
    await within(drawer).findByTestId('option-Rent');
    for (const typed of ['1200', '1,200.00', '£1200']) {
      await user.clear(search);
      await user.type(search, typed);
      expect(within(drawer).getByTestId('option-Rent')).toBeInTheDocument();
    }
  });

  it('says how many more there are, and closes without changing anything', async () => {
    onPhone();
    const api = setup({
      extra: {
        'GET /api/accounts': { status: 500, body: { error: 'No accounts' } },
        [`GET ${PATH}/options`]: Array.from({ length: 12 }, (_item, index) =>
          option({ id: `t${String(index)}`, payee: `Shop ${String(index)}`, amount: -100 }),
        ),
      },
      payment: { ...gym, amount: null },
    });
    const { user, drawer } = await open();
    expect(await within(drawer).findByText('2 more. Search to find them.')).toBeInTheDocument();
    expect(drawer).toHaveTextContent(`Due on ${formatDate('2026-12-10')}`);
    await user.click(within(drawer).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Gym is overdue' })).not.toBeInTheDocument();
    });
    expect(api.sent('POST', PATH)).toHaveLength(0);
  });

  it('says when nothing could be it, or the list can’t be read', async () => {
    setup({ extra: { [`GET ${PATH}/options`]: [] } });
    const { drawer } = await open();
    expect(await within(drawer).findByText(/^No transaction since a month before/)).toBeInTheDocument();
  });

  it('shows why the list can’t be read', async () => {
    setup({ extra: { [`GET ${PATH}/options`]: { status: 400, body: { error: 'Already matched' } } } });
    const { drawer } = await open();
    expect(await within(drawer).findByText('Already matched')).toBeInTheDocument();
  });
});
