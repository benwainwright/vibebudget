import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  account,
  mockApi,
  openListOptions,
  page,
  renderApp,
  transaction,
} from './support/harness.tsx';

const transfer = ({
  id,
  date,
  amount,
  transferAccountId,
}: {
  id: string;
  date: string;
  amount: number;
  transferAccountId: string;
}) =>
  transaction({ id, date, amount, payee: 'Transfer', categoryId: 'transfer', transferAccountId });

const transactions = [
  {
    ...transfer({ id: 't1', date: '2026-12-05', amount: -1000, transferAccountId: 'acc-2' }),
    balance: 9000,
  },
  transaction({ id: 'shop', date: '2026-12-05', amount: -350, payee: 'Shop' }),
  transfer({ id: 't2', date: '2026-12-05', amount: -500, transferAccountId: 'acc-3' }),
  transfer({ id: 't3', date: '2026-12-04', amount: -200, transferAccountId: 'acc-2' }),
];

const setup = (path = '/transactions?accountId=acc-1') => {
  mockApi({
    'GET /api/accounts': [
      account(),
      account({ id: 'acc-2', name: 'Bills' }),
      account({ id: 'acc-3', name: 'Holiday' }),
    ],
    'GET /api/categories': { groups: [], categories: [] },
    'GET /api/transactions': page(transactions),
  });
  return renderApp(path);
};

const shown = () =>
  screen.getAllByTestId(/^trans(action|fers)-/).map((row) => row.dataset['testid']);
const toggle = async () => screen.findByRole('switch', { name: 'Collapse transfers' });
const GROUP = 'transfers-2026-12-05';
const APART = [
  'transaction-Transfer',
  'transaction-Shop',
  'transaction-Transfer',
  'transaction-Transfer',
];

describe('a day’s transfers', () => {
  it('show as one entry, with their total, where they went and the balance after them, and a day’s only one as itself', async () => {
    setup();
    const group = await screen.findByTestId(GROUP);
    expect(shown()).toEqual([GROUP, 'transaction-Shop', 'transaction-Transfer']);
    expect(group).toHaveTextContent('2 transfers');
    expect(within(group).getByTestId('transfer-places')).toHaveTextContent(
      /^Bills, HolidayBills, Holiday$/,
    );
    expect(within(group).getByTestId('balance')).toHaveTextContent('£90.00');
    expect(group).toHaveTextContent('-£15.00');
  });

  it('name two of the places they went, and count the rest', async () => {
    const names = ['Bills', 'Holiday', 'Later', 'Needs'];
    mockApi({
      'GET /api/accounts': [account(), ...names.map((name) => account({ id: name, name }))],
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/transactions': page(
        [...names, 'Bills', 'gone'].map((to, index) =>
          transfer({ id: String(index), date: '2026-12-05', amount: -1, transferAccountId: to }),
        ),
      ),
    });
    renderApp('/transactions?accountId=acc-1');
    const places = within(await screen.findByTestId(GROUP)).getByTestId('transfer-places');
    expect(places).toHaveTextContent(/^Bills, Holiday, Later, NeedsBills, Holiday\+2$/);
    expect(places).toHaveAttribute('title', 'Bills, Holiday, Later, Needs');
  });

  it('are listed under their entry by pressing its name, and put away by pressing it again', async () => {
    const { user } = setup();
    const group = await screen.findByTestId(GROUP);
    const name = within(group).getByRole('button', { name: /^2 transfers on/ });
    await user.click(name);
    expect(shown()).toEqual([
      GROUP,
      'transaction-Transfer',
      'transaction-Transfer',
      'transaction-Shop',
      'transaction-Transfer',
    ]);
    expect(name).toHaveAttribute('aria-expanded', 'true');
    await user.click(name);
    expect(shown()).toHaveLength(3);
  });

  it('have a menu of their own with the right mouse button, to show, hide and choose them', async () => {
    const { user } = setup();
    const choose = async (name: string) => {
      fireEvent.contextMenu(await screen.findByTestId(GROUP));
      await user.click(await screen.findByRole('menuitem', { name }));
    };
    await choose('Show these transfers');
    expect(shown()).toHaveLength(5);
    await choose('Hide these transfers');
    expect(shown()).toHaveLength(3);
    await choose('Choose all 2');
    expect(await screen.findByText('2 chosen')).toBeInTheDocument();
    await choose('Choose none of them');
    await waitFor(() => {
      expect(screen.queryByText('2 chosen')).toBeNull();
    });
  });

  it('are chosen together', async () => {
    const { user } = setup();
    const group = await screen.findByTestId(GROUP);
    await user.click(within(group).getByRole('checkbox'));
    expect(await screen.findByText('2 chosen')).toBeInTheDocument();
    await user.click(within(group).getByText('-£15.00'));
    await waitFor(() => {
      expect(screen.queryByText('2 chosen')).toBeNull();
    });
    await user.click(screen.getByRole('checkbox', { name: 'Choose all shown' }));
    expect(await screen.findByText('4 chosen')).toBeInTheDocument();
  });

  it('show apart when turned off, and stay so until turned on again', async () => {
    const { user, unmount } = setup();
    await screen.findByTestId(GROUP);
    await openListOptions(user);
    await user.click(await toggle());
    expect(shown()).toEqual(APART);
    unmount();
    setup();
    await screen.findByTestId('transaction-Shop');
    expect(shown()).toEqual(APART);
    await openListOptions(user);
    await user.click(await toggle());
    expect(shown()).toContain(GROUP);
  });

  it('collapse on a pot’s own page too, with the same switch', async () => {
    mockApi({
      'GET /api/accounts': [
        account(),
        account({
          id: 'pot-acc',
          name: 'Holiday',
          pot: { accountId: 'acc-1', potId: 'pot-1', deleted: false, spentOn: null },
        }),
      ],
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/transactions': page(transactions),
    });
    const { user } = renderApp('/pots/acc-1/pot-1');
    expect(await screen.findByTestId(GROUP)).toBeInTheDocument();
    await openListOptions(user);
    await user.click(await toggle());
    expect(shown()).toEqual(APART);
  });

  it('collapse for every account, and with the oldest first', async () => {
    setup('/transactions?accountId=all&q=order by date asc');
    expect(await screen.findByTestId(GROUP)).toBeInTheDocument();
  });

  it.each(['payee = Transfer', 'order by amount'])(
    'show apart, and can’t be collapsed, for “%s”',
    async (query) => {
      const { user } = setup(`/transactions?accountId=acc-1&q=${query}`);
      await screen.findByTestId('transaction-Shop');
      expect(shown()).toEqual(APART);
      await openListOptions(user);
      expect(await toggle()).toBeDisabled();
      expect(screen.getByText('Only when sorted by date, with no search.')).toBeInTheDocument();
    },
  );
});
