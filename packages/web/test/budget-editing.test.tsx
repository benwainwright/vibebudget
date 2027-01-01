import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'bun:test';
import { assignInBudget, moveInBudget } from '#src/budget/assign-in-budget.ts';
import { computePartlyFundedBy, listShownGroups } from '#src/budget/shown-groups.ts';
import { evaluateMoneyInput } from '#src/lib/money-input.ts';
import { closeDialog, emptyBudget, mockApi, renderApp, pressOnceReady } from './support/harness.tsx';

const line = ({ id, name, extra = {} }: { id: string; name: string; extra?: Record<string, unknown> }) => ({
  id,
  name,
  hidden: false,
  target: null,
  targetSetHere: false,
  targetSnoozed: false,
  targetFunded: 0,
  targetRule: null,
  scheduled: [],
  billsShort: 0,
  assigned: 0,
  activity: 0,
  available: 0,
  ...extra,
});

const budget = (month: string, categories: ReturnType<typeof line>[]) => ({
  ...emptyBudget(month),
  readyToAssign: 1000,
  groups: [{ id: 'g1', name: 'Bills', assigned: 0, activity: 0, available: 0, categories }],
});

const needs = (extra: Record<string, unknown>, month = '2099-01') => computePartlyFundedBy(line({ id: 'a', name: 'A', extra }), month);

describe('amounts typed as changes or sums', () => {
  it('adds, takes away, and works out sums', () => {
    expect(evaluateMoneyInput('+50', 10_000)).toBe(15_000);
    expect(evaluateMoneyInput('-2.50', 10_000)).toBe(9750);
    expect(evaluateMoneyInput('-50+20', 10_000)).toBe(7000);
    expect(evaluateMoneyInput('+50-20', 10_000)).toBe(13_000);
    expect(evaluateMoneyInput('-5*2', 10_000)).toBe(9000);
    expect(evaluateMoneyInput('120+35.50', 0)).toBe(15_550);
    expect(evaluateMoneyInput('40*3-10/4', 0)).toBe(11_750);
    expect(evaluateMoneyInput('£1,000', 5)).toBe(100_000);
    expect(evaluateMoneyInput(' ', 5)).toBe(0);
    expect(evaluateMoneyInput('1/0', 5)).toBeNull();
    expect(evaluateMoneyInput('abc', 5)).toBeNull();
    expect(evaluateMoneyInput('1++2', 5)).toBeNull();
  });

  it('puts the amount back on Escape', async () => {
    mockApi({
      'GET /api/budget/2026-12': budget('2026-12', [line({ id: 'rent', name: 'Rent', extra: { assigned: 5000, available: 5000 } })]),
      'GET /api/accounts': [],
    });
    const { user } = renderApp('/budget/2026-12');
    const rent = await screen.findByLabelText('Assigned to Rent');
    await user.click(rent);
    await user.keyboard('999{Escape}');
    expect(rent).toHaveValue('50.00');
  });

  it('leaves a negative amount alone when you only pass through it', async () => {
    const api = mockApi({
      'GET /api/budget/2026-12': budget('2026-12', [line({ id: 'rent', name: 'Rent', extra: { assigned: -5000, available: 0 } })]),
      'GET /api/accounts': [],
    });
    const { user } = renderApp('/budget/2026-12');
    const rent = await screen.findByLabelText('Assigned to Rent');
    await user.click(rent);
    await user.keyboard('{Enter}');
    expect(rent).toHaveValue('-50.00');
    await user.click(rent);
    await user.keyboard('+0{Enter}');
    expect(rent).toHaveValue('-50.00');
    expect(api.requests.filter((request) => request.method !== 'GET')).toEqual([]);
  });
});

describe('the budget', () => {
  it('moves money between categories in the cached budget', () => {
    const month = budget('2026-12', [line({ id: 'rent', name: 'Rent', extra: { assigned: 100, available: 100 } })]) as never;
    const moved = moveInBudget(month, { fromCategoryId: 'rent', toCategoryId: 'gone', amount: 40 });
    expect(moved.groups[0]!.categories[0]).toMatchObject({ assigned: 60, available: 60 });
  });

  it('leaves hidden categories out of the groups and their totals, whatever they hold', () => {
    const group = (id: string, categories: ReturnType<typeof line>[]) => ({
      id,
      name: id,
      assigned: 999,
      activity: 999,
      available: 999,
      categories,
    });
    const groups = listShownGroups([
      group('mixed', [
        line({ id: 'rent', name: 'Rent', extra: { assigned: 500, activity: -200, available: 300 } }),
        line({ id: 'power', name: 'Power', extra: { assigned: 100, activity: -150, available: -50 } }),
        line({ id: 'old', name: 'Old', extra: { hidden: true, assigned: 40, activity: -10, available: 30 } }),
      ]),
      group('all hidden', [line({ id: 'gone', name: 'Gone', extra: { hidden: true, available: 0 } })]),
      group('hidden with money', [line({ id: 'owing', name: 'Owing', extra: { hidden: true, available: -700 } })]),
      group('empty', []),
    ] as never);
    expect(groups.map((shown) => shown.id)).toEqual(['mixed', 'hidden with money', 'empty']);
    expect(groups[0]).toMatchObject({ assigned: 600, activity: -350, available: 250 });
    expect(groups[0]!.categories.map((category) => category.id)).toEqual(['rent', 'power']);
    expect(groups.map(({ hidden }) => hidden.available)).toEqual([30, -700, 0]);
    expect(groups[0]!.hidden).toMatchObject({ assigned: 40, activity: -10 });
    expect(groups[2]).toMatchObject({ assigned: 0, activity: 0, available: 0 });
  });

  it('says nothing of hidden categories without money', async () => {
    mockApi({
      'GET /api/budget/2026-12': budget('2026-12', [
        line({ id: 'rent', name: 'Rent', extra: { available: 500 } }),
        line({ id: 'water', name: 'Water', extra: { hidden: true } }),
      ]),
      'GET /api/accounts': [],
    });
    renderApp('/budget/2026-12');
    expect(await screen.findByTestId('category-Rent')).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /In hidden categories/ })).not.toBeInTheDocument();
  });

  it('says what a group’s hidden categories hold, without showing them', async () => {
    mockApi({
      'GET /api/budget/2026-12': budget('2026-12', [
        line({ id: 'rent', name: 'Rent', extra: { available: 500 } }),
        line({ id: 'water', name: 'Water', extra: { hidden: true, available: 300 } }),
      ]),
      'GET /api/accounts': [],
    });
    renderApp('/budget/2026-12');
    expect(await screen.findByTestId('category-Rent')).toBeInTheDocument();
    expect(screen.queryByTestId('category-Water')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('group-Bills')).getByText('£5.00')).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /In hidden categories/ })).getByText('£3.00')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Bills' }));
    expect(screen.queryByRole('row', { name: /In hidden categories/ })).not.toBeInTheDocument();
  });

  it('doesn’t warn about bills in months that are over', () => {
    const bill = { name: 'Rent', date: '2025-01-20', amount: -5000, recurringId: 'r1', paid: false };
    const past = budget('2025-01', [line({ id: 'rent', name: 'Rent', extra: { scheduled: [bill] } })]);
    expect(assignInBudget({ budget: past, categoryId: 'rent', amount: 100 }).groups[0]!.categories[0]!.billsShort).toBe(0);
  });

  it('leaves bills after pay day out of what a category is short as you assign', () => {
    const bills = ['2099-01-10', '2099-01-20'].map((date) => ({ name: 'Rent', date, amount: -5000, recurringId: 'r1', status: 'due' }));
    const later = { ...budget('2099-01', [line({ id: 'rent', name: 'Rent', extra: { scheduled: bills } })]), billsUntil: '2099-01-15' };
    expect(assignInBudget({ budget: later, categoryId: 'rent', amount: 1000 }).groups[0]!.categories[0]!.billsShort).toBe(4000);
    const owing = {
      ...budget('2099-01', [line({ id: 'rent', name: 'Rent', extra: { scheduled: bills, owedBefore: 700 } })]),
      billsUntil: '2099-01-15',
    };
    expect(assignInBudget({ budget: owing, categoryId: 'rent', amount: 1000 }).groups[0]!.categories[0]!.billsShort).toBe(4700);
  });

  it('counts what you assign towards the target straight away', () => {
    const month = budget('2099-01', [
      line({ id: 'food', name: 'Food', extra: { target: 5000, targetFunded: 1000, assigned: 1000, available: 1000 } }),
    ]);
    expect(assignInBudget({ budget: month, categoryId: 'food', amount: 5000 }).groups[0]!.categories[0]!.targetFunded).toBe(5000);
  });

  it('says how much more a partly funded category needs', () => {
    const bill = { name: 'Rent', date: '2099-01-20', amount: -5000, recurringId: 'r1', status: 'due' };
    expect(needs({ available: 2000, target: 5000, targetFunded: 2000 })).toBe(3000);
    expect(needs({ available: 5000, target: 5000, targetFunded: 5000 })).toBe(0);
    expect(needs({ available: 2000, scheduled: [bill] })).toBe(3000);
    expect(needs({ available: 2000, target: 2500, targetFunded: 2000, scheduled: [bill] })).toBe(3000);
    expect(needs({ available: 5000, scheduled: [bill] })).toBe(0);
    expect(needs({ available: 5000, leftoverNotCounted: 5000, scheduled: [bill] })).toBe(5000);
    expect(needs({ available: 2000, target: 5000, targetLikely: 3000, targetFunded: 2000 })).toBe(1000);
    expect(needs({ available: 0, target: 5000 })).toBe(0);
    expect(needs({ available: 2000, scheduled: [{ ...bill, date: '2025-01-20' }] }, '2025-01')).toBe(0);
  });

  it('shows partly funded categories in yellow and funded ones in green', async () => {
    mockApi({
      'GET /api/budget/2026-12': budget('2026-12', [
        line({ id: 'food', name: 'Food', extra: { target: 5000, targetFunded: 2000, available: 2000 } }),
        line({ id: 'fun', name: 'Fun', extra: { target: 5000, targetFunded: 5000, available: 5000 } }),
      ]),
      'GET /api/accounts': [],
    });
    renderApp('/budget/2026-12');
    const food = within(await screen.findByTestId('category-Food')).getByTestId('available');
    expect(food).toHaveClass('ant-tag-gold');
    expect(food).toHaveAttribute('data-tip', 'Partly funded: needs £30.00 more');
    expect(within(screen.getByTestId('category-Fun')).getByTestId('available')).toHaveClass('ant-tag-green');
  });

  it('covers overspending from another category, and moves spare money elsewhere', async () => {
    let saved = budget('2026-12', [
      line({ id: 'rent', name: 'Rent', extra: { assigned: 10_000, available: 10_000 } }),
      line({ id: 'power', name: 'Power', extra: { activity: -500, available: -500 } }),
      line({ id: 'old', name: 'Old', extra: { hidden: true } }),
    ]);
    const api = mockApi({
      'GET /api/budget/2026-12': () => saved,
      'GET /api/accounts': [],
      'POST /api/budget/2026-12/move': ({ body }: { body: { fromCategoryId: string; toCategoryId: string; amount: number } }) => {
        saved = moveInBudget(saved, body) as never;
        return { ok: true };
      },
    });
    const { user } = renderApp('/budget/2026-12');
    await user.click(await screen.findByRole('button', { name: /move money for Power$/ }));
    const cover = await screen.findByRole('dialog', { name: 'Cover Power' });
    expect(await within(cover).findByLabelText('Amount to move')).toHaveValue('5.00');
    await user.click(within(cover).getByRole('button', { name: /^Take it from Rent\b/ }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/budget/2026-12/move')[0]?.body).toEqual({ fromCategoryId: 'rent', toCategoryId: 'power', amount: 500 });
    });
    await waitFor(() => {
      expect(within(screen.getByTestId('category-Power')).getByTestId('available')).toHaveTextContent('£0.00');
    });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /move money for Rent$/ }));
    const move = await screen.findByRole('dialog', { name: 'Move money from Rent' });
    const amount = within(move).getByLabelText('Amount to move');
    expect(amount).toHaveValue('95.00');
    expect(
      within(move)
        .getAllByRole('button', { name: /^Move it to/ })
        .map((button) => button.textContent.split(',', 1)[0]),
    ).toEqual(['Move it to Ready to Assign', 'Move it to Power', 'Move it to Old']);
    expect(screen.queryByTestId('category-Old')).not.toBeInTheDocument();
    await user.type(within(move).getByLabelText('Search categories'), 'nope');
    expect(within(move).getByText('No categories match “nope”.')).toBeInTheDocument();
    await user.clear(within(move).getByLabelText('Search categories'));
    await user.type(within(move).getByLabelText('Search categories'), 'pow');
    expect(within(move).queryByRole('button', { name: /^Move it to Old\b/ })).not.toBeInTheDocument();
    await user.clear(amount);
    await user.type(amount, '20');
    await user.click(within(move).getByRole('button', { name: /^Move it to Power\b/ }));
    expect(await screen.findByText('Moved £20.00 from Rent to Power')).toBeInTheDocument();
    await waitFor(() => {
      expect(api.sent('POST', '/api/budget/2026-12/move')[1]?.body).toEqual({
        fromCategoryId: 'rent',
        toCategoryId: 'power',
        amount: 2000,
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('category-Rent')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Undo' }).at(-1) as HTMLElement);
    await waitFor(() => {
      expect(api.sent('POST', '/api/budget/2026-12/move')[2]?.body).toEqual({
        fromCategoryId: 'power',
        toCategoryId: 'rent',
        amount: 2000,
      });
    });
  }, 20_000);

  it('puts everything assigned in a month back in Ready to Assign', async () => {
    let saved = budget('2026-12', [line({ id: 'rent', name: 'Rent', extra: { assigned: 5000, available: 5000 } })]);
    const api = mockApi({
      'GET /api/budget/2026-12': () => saved,
      'GET /api/accounts': [],
      'POST /api/budget/2026-12/reset': () => {
        saved = assignInBudget({ budget: saved, categoryId: 'rent', amount: 0 }) as never;
        return { ok: true };
      },
    });
    const { user } = renderApp('/budget/2026-12');
    await pressOnceReady(user, 'Reset');
    await user.click(await screen.findByRole('menuitem', { name: 'Reset assigned' }));
    expect(await screen.findByText('Reset assigned in December 2026?')).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reset' }));
    expect(await screen.findByLabelText('Assigned to Rent')).toHaveValue('0.00');
    await waitFor(() => {
      expect(api.sent('POST', '/api/budget/2026-12/reset')).toHaveLength(1);
    });
  });

  it('leaves nothing available, putting unspent money back in Ready to Assign and covering overspending', async () => {
    let saved = budget('2026-12', [
      line({ id: 'rent', name: 'Rent', extra: { assigned: 5000, activity: -3000, available: 2000 } }),
      line({ id: 'power', name: 'Power', extra: { assigned: 1000, activity: -1500, available: -500 } }),
    ]);
    const api = mockApi({
      'GET /api/budget/2026-12': () => saved,
      'GET /api/accounts': [],
      'POST /api/budget/2026-12/reset-available': () => {
        saved = assignInBudget({
          budget: assignInBudget({ budget: saved, categoryId: 'rent', amount: 3000 }),
          categoryId: 'power',
          amount: 1500,
        }) as never;
        return { ok: true };
      },
    });
    const { user } = renderApp('/budget/2026-12');
    await pressOnceReady(user, 'Reset');
    await user.click(await screen.findByRole('menuitem', { name: 'Reset available' }));
    expect(await screen.findByText('Reset available in December 2026?')).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reset' }));
    expect(await screen.findByLabelText('Assigned to Rent')).toHaveValue('30.00');
    expect(screen.getByLabelText('Assigned to Power')).toHaveValue('15.00');
    await waitFor(() => {
      expect(api.sent('POST', '/api/budget/2026-12/reset-available')).toHaveLength(1);
    });
  });

  it('refuses to move money that isn’t there, before asking the server', async () => {
    const api = mockApi({
      'GET /api/budget/2026-12': budget('2026-12', [
        line({ id: 'rent', name: 'Rent', extra: { available: 0 } }),
        line({ id: 'power', name: 'Power', extra: { activity: -500, available: -500 } }),
        line({ id: 'fun', name: 'Fun', extra: { assigned: 200, available: 200 } }),
      ]),
      'GET /api/accounts': [],
    });
    const { user } = renderApp('/budget/2026-12');
    await user.click(await screen.findByRole('button', { name: /move money for Rent$/ }));
    expect(await screen.findByText('Rent has no money to move this month.')).toBeInTheDocument();
    await closeDialog(user);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /move money for Fun$/ }));
    const amount = await screen.findByLabelText('Amount to move');
    await user.clear(amount);
    const power = screen.getByRole('button', { name: /^Move it to Power\b/ });
    expect(power).toBeDisabled();
    await user.type(amount, '0');
    expect(power).toBeDisabled();
    await user.type(amount, '20');
    expect(screen.getByText('Fun only has £2.00 to move')).toBeInTheDocument();
    expect(power).toBeDisabled();
    expect(api.sent('POST', '/api/budget/2026-12/move')).toHaveLength(0);
  }, 20_000);

  it('covers overspending from Ready to Assign, and opens a category’s transactions', async () => {
    let saved = budget('2026-12', [line({ id: 'power', name: 'Power', extra: { activity: -500, available: -500 } })]);
    const api = mockApi({
      'GET /api/budget/2026-12': () => saved,
      'GET /api/accounts': [],
      'POST /api/budget/2026-12/move': ({ body }: { body: { fromCategoryId: string; toCategoryId: string; amount: number } }) => {
        saved = moveInBudget(saved, body) as never;
        return { ok: true };
      },
    });
    const { user } = renderApp('/budget/2026-12');
    await user.click(await screen.findByRole('button', { name: /move money for Power$/ }));
    await user.click(await screen.findByRole('button', { name: /^Take it from Ready to Assign\b/ }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/budget/2026-12/move')[0]?.body).toEqual({
        fromCategoryId: 'income',
        toCategoryId: 'power',
        amount: 500,
      });
    });
    await waitFor(() => {
      expect(within(screen.getByTestId('category-Power')).getByTestId('available')).toHaveTextContent('£0.00');
    });
    expect(screen.getByRole('link', { name: 'Activity in Power' })).toHaveAttribute(
      'href',
      `/transactions?q=${encodeURIComponent('category = Power and month = 2026-12')}`,
    );
  }, 20_000);

  it('says why money can’t be moved when the budget won’t load, or the category has gone', async () => {
    mockApi({
      'GET /api/budget/2026-12': budget('2026-12', []),
      'GET /api/budget/2026-11': { status: 500, body: { error: 'Budget broke' } },
      'GET /api/budgets': { status: 500, body: { error: 'Budget broke' } },
      'GET /api/accounts': [],
    });
    const { unmount } = renderApp('/move/rent?month=2026-12');
    expect(await screen.findByText('That category no longer exists.')).toBeInTheDocument();
    unmount();
    renderApp('/move/rent?month=2026-11');
    expect(
      await within(await screen.findByRole('dialog', { name: 'Move money' })).findByText('Couldn’t load your budget'),
    ).toBeInTheDocument();
  });
});
