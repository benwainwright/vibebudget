import { cellsIn, getByTip } from '#test/support/finding.ts';
import { required } from '@budget/core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { account, mockApi, onPhone, openListOptions, openMenu, page, pendingPayment, renderApp, transaction } from './support/harness.tsx';

const cafe = transaction({ memo: 'CAFE 123', note: 'With Sam', tags: ['fun'], recurringId: 's1', originalPayee: 'CAFE LTD' });
const plain = transaction({ id: 't2', payee: 'Shop', date: '2026-12-02' });

const setup = (extra: Record<string, unknown> = {}) => {
  const api = mockApi({
    'GET /api/accounts': [account()],
    'GET /api/categories': { groups: [], categories: [] },
    'GET /api/recurring': [],
    'GET /api/transactions': page([cafe, plain]),
    ...extra,
  });
  return { api, ...renderApp('/transactions?accountId=acc-1') };
};

const onScreenWhere = (isMatch: (query: string) => boolean) => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: isMatch(query),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
};

const inMediumWindow = () => {
  onScreenWhere((query) => query.includes('pointer') || /min-width: (36|48|62)em/.test(query));
};

const headings = () => screen.getAllByRole('columnheader').flatMap((heading) => heading.dataset['column'] ?? []);

describe('the columns of transactions on a computer', () => {
  it('include the memo and note, and can be hidden, shown and reset', async () => {
    const { user } = setup();
    const row = await screen.findByTestId('transaction-Cafe');
    expect(within(row).getByRole('cell', { name: 'CAFE 123' })).toBeInTheDocument();
    expect(within(row).getByRole('cell', { name: 'With Sam' })).toBeInTheDocument();
    expect(headings()).toEqual(['date', 'payee', 'category', 'memo', 'note', 'amount', 'balance']);
    await openListOptions(user);
    await user.click(await screen.findByRole('checkbox', { name: 'Memo' }));
    expect(headings()).not.toContain('memo');
    expect(within(row).queryByText('CAFE 123')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reset columns' }));
    expect(headings()).toContain('memo');
  });

  it('sort by the memo and note too', async () => {
    const { user } = setup();
    const box = await screen.findByRole('combobox', { name: 'Search transactions' });
    await user.click(await screen.findByRole('button', { name: 'Sort by memo' }));
    expect(box).toHaveValue('order by memo asc');
    await user.click(screen.getByRole('button', { name: 'Sort by note' }));
    expect(box).toHaveValue('order by note asc');
  });

  it('can be resized', async () => {
    setup();
    await screen.findByTestId('transaction-Cafe');
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 40));
    fireEvent.keyDown(screen.getByRole('slider', { name: /date/i }), { key: 'ArrowRight' });
    expect(document.querySelectorAll('col')[1]).toHaveStyle({ width: '210px' });
    expect(screen.queryByRole('slider', { name: /balance/i })).not.toBeInTheDocument();
  });
});

describe('a transaction’s menu', () => {
  it('opens with the right mouse button, and closes with Escape', async () => {
    const { user } = setup();
    await openMenu(user, 'Cafe');
    expect(await screen.findByRole('menuitem', { name: 'Edit' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument();
    });
  });

  it('opens from anywhere in the row, links and the category included', async () => {
    const { user } = setup();
    const row = await screen.findByTestId('transaction-Cafe');
    const category = within(row).getByRole('button', { name: /^Category for Cafe:/ });
    for (const part of [
      within(row).getByRole('button', { name: 'Show only Cafe' }),
      getByTip(row, 'Edit this scheduled payment'),
      category,
    ]) {
      expect(fireEvent.contextMenu(part)).toBe(false);
    }
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    expect(await screen.findByRole('form', { name: 'Edit transaction' })).toBeInTheDocument();
  });

  it('leaves what a row opens elsewhere on the page alone', async () => {
    const { user } = setup();
    const row = await screen.findByTestId('transaction-Cafe');
    await user.click(within(row).getByRole('button', { name: /^Category for Cafe:/ }));
    const list = await waitFor(() => required(document.querySelector('.ant-select-dropdown')));
    expect(row).not.toContainElement(list as HTMLElement);
    expect(fireEvent.contextMenu(list)).toBe(true);
  });

  it('settles a pending payment, or shows only its payee', async () => {
    const { api, user } = setup({
      'GET /api/pending': [pendingPayment(), pendingPayment({ importId: 'p2', payee: '' })],
      'POST /api/pending/acc-1/p1/settle': { ok: true },
    });
    fireEvent.contextMenu(await screen.findByTestId('pending-'));
    expect(await screen.findByRole('menuitem', { name: 'Settle now' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /^Show only/ })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    fireEvent.contextMenu(screen.getByTestId('pending-Card shop'));
    await user.click(await screen.findByRole('menuitem', { name: 'Settle now' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/pending/acc-1/p1/settle')).toHaveLength(1);
    });
    fireEvent.contextMenu(screen.getByTestId('pending-Card shop'));
    await user.click(await screen.findByRole('menuitem', { name: 'Show only Card shop' }));
    expect(await screen.findByDisplayValue('payee = "Card shop"')).toBeInTheDocument();
  });

  it('opens from the keyboard', async () => {
    const { user } = setup();
    const button = await screen.findByRole('button', { name: 'More for Cafe' });
    button.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('menuitem', { name: 'Edit' })).toBeInTheDocument();
  });

  it('has a button on a phone, and no right button', async () => {
    onPhone();
    const { user } = setup();
    const row = await screen.findByTestId('transaction-Cafe');
    expect(fireEvent.contextMenu(row)).toBe(true);
    await user.click(within(row).getByRole('button', { name: 'More for Cafe' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    expect(await screen.findByRole('form', { name: 'Edit transaction' })).toBeInTheDocument();
  });
});

it('keeps the menu’s button in a table on a screen without a mouse', async () => {
  onScreenWhere((query) => !query.includes('pointer'));
  const { user } = setup();
  const row = await screen.findByTestId('transaction-Cafe');
  expect(cellsIn(row)).toHaveLength(document.querySelectorAll('col').length);
  expect(within(row).getByRole('button', { name: 'More for Cafe' })).toBeInTheDocument();
  await openListOptions(user);
  expect(await screen.findByRole('group', { name: 'Columns' })).toBeInTheDocument();
});

describe('transactions in a window too narrow for a table', () => {
  it('only speak their headings, with nothing to sort by', async () => {
    inMediumWindow();
    setup();
    expect(await screen.findByTestId('transaction-Cafe')).toHaveTextContent('CAFE 123');
    expect(screen.getAllByRole('columnheader')[0]?.closest('thead')).toHaveClass(/spokenHead/);
    expect(screen.queryByRole('button', { name: /^Sort by/ })).not.toBeInTheDocument();
  });

  it('are all ticked from the bar that shows once one is', async () => {
    inMediumWindow();
    const { user } = setup();
    await user.click(await screen.findByRole('checkbox', { name: 'Choose Cafe' }));
    await user.click(screen.getByRole('checkbox', { name: 'Choose all shown' }));
    expect(screen.getByText('2 chosen')).toBeInTheDocument();
  });
});

describe('transactions on a phone', () => {
  it('only speak their headings, and say only who, what for, how much and when', async () => {
    onPhone();
    setup();
    const row = await screen.findByTestId('transaction-Cafe');
    expect(screen.getAllByRole('columnheader')[0]?.closest('thead')).toHaveClass(/spokenHead/);
    expect(row).not.toHaveTextContent('CAFE 123');
    for (const hint of ['Scheduled payment: unknown', 'Tagged fun', 'Note: With Sam']) {
      expect(within(row).getByLabelText(hint)).toBeInTheDocument();
    }
    expect(within(screen.getByTestId('transaction-Shop')).queryByLabelText(/^(Scheduled|Tagged|Note)/)).not.toBeInTheDocument();
  });

  it('are all ticked from the bar that shows once one is', async () => {
    onPhone();
    const { user } = setup();
    expect(await screen.findByTestId('transaction-Cafe')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Choose all shown' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Choose Cafe' }));
    await user.click(screen.getByRole('checkbox', { name: 'Choose all shown' }));
    expect(screen.getByText('2 chosen')).toBeInTheDocument();
  });

  it('collapse a day’s transfers, and show pending payments with only what matters', async () => {
    onPhone();
    const transfers = ['t3', 't4'].map((id) => transaction({ id, categoryId: 'transfer', payee: 'Transfer' }));
    const { api, user } = setup({
      'GET /api/transactions': page(transfers),
      'GET /api/pending': [pendingPayment({ recurringId: 's1', typedId: 't9' })],
      'POST /api/pending/acc-1/p1/settle': { ok: true },
    });
    expect(await screen.findByTestId('transfers-2026-12-03')).toHaveTextContent('2 transfers');
    const pending = screen.getByTestId('pending-Card shop');
    expect(pending).toHaveTextContent('Pending');
    expect(pending).toHaveTextContent('Typed in');
    await user.click(within(pending).getByRole('button', { name: 'Settle Card shop now' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/pending/acc-1/p1/settle')).toHaveLength(1);
    });
  });
});

it('puts a memo and note beside the payee where there’s no room for columns', async () => {
  onScreenWhere((query) => ['(min-width: 48em)', '(min-width: 36em)'].includes(query));
  const { user } = setup();
  const row = await screen.findByTestId('transaction-Cafe');
  expect(within(row).getByTestId('memo')).toHaveTextContent('CAFE 123');
  expect(within(row).getByTestId('note')).toHaveTextContent('With Sam');
  await openListOptions(user);
  expect(await screen.findByRole('switch', { name: 'Collapse transfers' })).toBeInTheDocument();
  expect(screen.queryByRole('group', { name: 'Columns' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Resize/ })).not.toBeInTheDocument();
});
