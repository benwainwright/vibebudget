import { findByTip, getByTip } from '#test/support/finding.ts';
import { hasText } from '@budget/core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from './support/harness.tsx';
import { month, budget, setup } from './support/budget-page.tsx';

describe('BudgetPage', () => {
  it('shows targets', async () => {
    const [bills] = budget().groups;
    const monthly = {
      kind: 'monthly',
      mode: 'add',
      amount: 5000,
      dueDate: null,
      repeat: true,
      every: 1,
      unit: 'month',
    };
    setup(
      budget({
        groups: [
          {
            ...bills,
            categories: bills!.categories.map((category) => ({
              ...category,
              ...(category.id === 'rent' && {
                target: 5000,
                targetFunded: 100_000,
                targetRule: monthly,
              }),
              ...(category.id === 'power' && {
                target: 90_000,
                targetRule: {
                  ...monthly,
                  kind: 'weekly',
                  amount: 22_500,
                  dueDate: '2026-12-05',
                  unit: 'week',
                },
              }),
            })),
          },
        ],
      }),
    );
    renderApp(`/budget/${month}`);
    const rent = await screen.findByTestId('category-Rent');
    expect(getByTip(rent, 'Target £50.00 by the last day of each month')).toBeInTheDocument();
    expect(
      getByTip(
        screen.getByTestId('category-Power'),
        'Target £225.00 every Saturday · £900.00 to go',
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('category-Phone')).getByText('Set target'),
    ).toBeInTheDocument();
  });

  it('shows how far through funding each target is, marking the steps of a longer one', async () => {
    const rule = (fields: Record<string, unknown>) => ({
      mode: 'add',
      dueDate: '2027-05-01',
      repeat: true,
      every: 1,
      ...fields,
    });
    const [bills] = budget().groups;
    const lines: Record<string, Record<string, unknown>> = {
      rent: {
        targetRule: rule({ kind: 'yearly', unit: 'year', amount: 60_000 }),
        targetProgress: { saved: 30_000, total: 60_000, steps: 6, step: 1, due: 10_000 },
      },
      power: {
        targetRule: rule({ kind: 'custom', unit: 'month', repeat: false, amount: 120_000 }),
        targetProgress: { saved: 10_000, total: 120_000, steps: 3, step: 1, due: 40_000 },
      },
      phone: {
        targetRule: rule({ kind: 'weekly', unit: 'week', amount: 5000 }),
        targetProgress: { saved: 25_000, total: 20_000, steps: 4, step: 4, due: 20_000 },
      },
      water: {
        hidden: false,
        targetRule: rule({ kind: 'monthly', unit: 'month', amount: 0 }),
        targetProgress: { saved: 0, total: 0, steps: 1, step: 1, due: 0 },
      },
    };
    setup(
      budget({
        groups: [
          {
            ...bills,
            categories: bills!.categories.map((category) => ({
              ...category,
              ...lines[category.id],
            })),
          },
        ],
      }),
    );
    renderApp(`/budget/${month}`);
    const rent = await screen.findByRole('progressbar', { name: 'Target progress for Rent' });
    expect(rent).toHaveAttribute(
      'aria-valuetext',
      '£300.00 of £600.00 found. £100.00 by the end of this month.',
    );
    expect(within(rent).getAllByTestId('target-step')).toHaveLength(5);
    expect(within(rent).getAllByTestId('target-step')[0]).toHaveClass('now');
    expect(rent.firstElementChild).toHaveStyle({ width: '50%' });
    expect(rent.firstElementChild).not.toHaveClass('behind');

    const power = screen.getByRole('progressbar', { name: 'Target progress for Power' });
    expect(power.firstElementChild).toHaveClass('behind');

    const phone = screen.getByRole('progressbar', { name: 'Target progress for Phone' });
    expect(phone).toHaveAttribute('aria-valuetext', '£250.00 of £200.00 this month.');
    expect(phone).toHaveAttribute('aria-valuenow', '20000');
    expect(phone.firstElementChild).toHaveClass('done');
    expect(
      screen.queryByRole('progressbar', { name: 'Target progress for Water' }),
    ).not.toBeInTheDocument();
  });

  it('sets weekly, monthly, yearly and custom targets from this month on, or ends them', async () => {
    let current = budget();
    const line = (id: string, changes: Record<string, unknown>) => {
      const [bills] = current.groups;
      current = budget({
        groups: [
          {
            ...bills,
            categories: bills!.categories.map((category) =>
              category.id === id ? { ...category, ...changes } : category,
            ),
          },
        ],
      });
    };
    line('rent', {
      target: 5000,
      targetSetHere: false,
      targetSnoozed: false,
      targetRule: {
        kind: 'monthly',
        mode: 'refill',
        amount: 5000,
        dueDate: '2000-01-12',
        repeat: true,
        every: 1,
        unit: 'month',
      },
    });
    const api = setup(() => current, {
      'PUT /api/budget/2026-12/categories/phone/target': ({
        body,
      }: {
        body: { amount: number | null };
      }) => {
        line('phone', {
          target: body.amount,
          targetRule: body.amount === null ? null : body,
          targetSetHere: true,
        });
        return { month, categoryId: 'phone', ...body };
      },
      'PUT /api/budget/2026-12/categories/rent/target': { status: 400, body: { error: 'Nope' } },
    });
    const sent = () => api.bodies('PUT', '/api/budget/2026-12/categories/phone/target');
    const { user } = renderApp(`/budget/${month}`);
    const phone = () => screen.getByTestId('category-Phone');
    const dialog = () => screen.getByRole('dialog');
    const choose = async (label: string, option: string | RegExp) => {
      await user.click(within(dialog()).getByLabelText(label, { selector: 'input' }));
      await user.click(await screen.findByRole('option', { name: option }));
    };
    const save = () => user.click(within(dialog()).getByRole('button', { name: /^(Add|Save)$/ }));
    const base = { mode: 'add', repeat: true, every: 1 };

    await user.click(await screen.findByRole('button', { name: /target for Phone$/ }));
    expect(
      within(dialog()).getByText('Applies from December 2026 until a later month sets another.'),
    ).toBeInTheDocument();
    expect(within(dialog()).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    await save();
    expect(within(dialog()).getByText('Enter an amount, like 12.50')).toBeInTheDocument();
    await user.type(within(dialog()).getByLabelText('I need'), 'lots');
    await save();
    expect(within(dialog()).getByText('Enter an amount, like 12.50')).toBeInTheDocument();
    await user.clear(within(dialog()).getByLabelText('I need'));
    await user.type(within(dialog()).getByLabelText('I need'), '30');
    expect(within(dialog()).getByText('Set aside another £30.00')).toBeInTheDocument();
    await save();
    await waitFor(() => {
      expect(sent()).toEqual([
        { ...base, kind: 'monthly', amount: 3000, dueDate: '2000-01-31', unit: 'month' },
      ]);
    });
    expect(
      await findByTip(phone(), 'Target £30.00 by the last day of each month · £30.00 to go'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /target for Phone$/ }));
    expect(within(dialog()).getByLabelText('I need')).toHaveValue('30.00');
    await choose('By', 'The 2nd');
    await save();
    await waitFor(() => {
      expect(sent()[1]).toMatchObject({ kind: 'monthly', dueDate: '2000-01-02' });
    });
    expect(await findByTip(phone(), /Target £30.00 by the 2nd of each month/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /target for Phone$/ }));
    await user.click(within(dialog()).getByText('Weekly'));
    await choose('Every', 'Monday');
    await choose('Next month I want to', /^Refill up to £30.00\/week/);
    await save();
    await waitFor(() => {
      expect(sent()[2]).toEqual({
        ...base,
        mode: 'refill',
        kind: 'weekly',
        amount: 3000,
        dueDate: '2026-12-07',
        unit: 'week',
      });
    });
    expect(await findByTip(phone(), /Target £30.00 every Monday/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /target for Phone$/ }));
    expect(within(dialog()).getByText('Monday')).toBeInTheDocument();
    await user.click(within(dialog()).getByText('Yearly'));
    await save();
    expect(within(dialog()).getByText('Choose a date')).toBeInTheDocument();
    fireEvent.change(within(dialog()).getByLabelText('By'), { target: { value: '2027-03-01' } });
    expect(within(dialog()).getByText('Next year I want to')).toBeInTheDocument();
    await save();
    await waitFor(() => {
      expect(sent()[3]).toMatchObject({ kind: 'yearly', dueDate: '2027-03-01', unit: 'year' });
    });
    expect(await findByTip(phone(), /Target £30.00 by 1 Mar each year/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /target for Phone$/ }));
    expect(within(dialog()).getByLabelText('By')).toHaveValue('1 Mar 2027');
    await user.click(within(dialog()).getByText('Custom'));
    expect(within(dialog()).getByLabelText('Due on')).toHaveValue('1 Mar 2027');
    await choose('I want to', /^Set aside £30.00/);
    fireEvent.change(within(dialog()).getByLabelText('Every'), { target: { value: '2' } });
    await choose('Unit', 'Week');
    await save();
    await waitFor(() => {
      expect(sent()[4]).toEqual({
        ...base,
        kind: 'custom',
        amount: 3000,
        dueDate: '2027-03-01',
        every: 2,
        unit: 'week',
      });
    });
    expect(
      await findByTip(phone(), /Target £30.00 every 2 weeks from 1 Mar 2027/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /target for Phone$/ }));
    await user.click(within(dialog()).getByLabelText('Repeat'));
    await save();
    await waitFor(() => {
      expect(sent()[5]).toMatchObject({ kind: 'custom', repeat: false });
    });
    expect(await findByTip(phone(), /Target £30.00 by 1 Mar 2027/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /target for Phone$/ }));
    await user.click(within(dialog()).getByLabelText('Repeat'));
    fireEvent.change(within(dialog()).getByLabelText('Every'), { target: { value: '1' } });
    await choose('Unit', 'Month');
    await save();
    expect(
      await findByTip(phone(), /Target £30.00 every month from 1 Mar 2027/),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /target for Phone$/ }));
    await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: /target for Phone$/ }));
    await user.click(within(dialog()).getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: /target for Phone$/ }));
    await user.click(within(dialog()).getByRole('button', { name: 'Delete target' }));
    await user.click(
      within(await screen.findByRole('tooltip')).getByRole('button', { name: 'Delete' }),
    );
    await waitFor(() => {
      expect(sent().at(-1)).toEqual({ amount: null });
    });
    expect(sent()).toHaveLength(8);
    expect(await within(phone()).findByText('Set target')).toBeInTheDocument();

    expect(
      getByTip(screen.getByTestId('category-Rent'), /Target £50.00 by the 12th of each month/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /target for Rent$/ }));
    expect(within(dialog()).getByText(/Carried on from an earlier month/)).toBeInTheDocument();
    await user.click(within(dialog()).getByRole('button', { name: 'Delete target' }));
    await user.click(
      within(await screen.findByRole('tooltip')).getByRole('button', { name: 'Delete' }),
    );
    expect(await screen.findByText('Nope')).toBeInTheDocument();
  }, 30_000);

  it('goes back to the earlier month’s target, only where this month changed it', async () => {
    const [bills] = budget().groups;
    const monthly = {
      kind: 'monthly',
      mode: 'add',
      amount: 5000,
      dueDate: null,
      repeat: true,
      every: 1,
      unit: 'month',
    };
    const lines: Record<string, Record<string, unknown>> = {
      rent: {
        target: 7000,
        targetRule: { ...monthly, amount: 7000 },
        targetSetHere: true,
        targetBefore: monthly,
      },
      power: { targetSetHere: true, targetBefore: { ...monthly, amount: 2000 } },
      phone: { target: 3000, targetRule: { ...monthly, amount: 3000 }, targetBefore: null },
    };
    const url = (id: string) => `/api/budget/${month}/categories/${id}/target`;
    const api = setup(
      () =>
        budget({
          groups: [
            {
              ...bills,
              categories: bills!.categories.map((category) => ({
                ...category,
                ...lines[category.id],
              })),
            },
          ],
        }),
      {
        [`DELETE ${url('rent')}`]: () => {
          lines['rent'] = { target: 5000, targetRule: monthly, targetBefore: null };
          return { ok: true };
        },
        [`DELETE ${url('power')}`]: { status: 400, body: { error: 'Nope' } },
        [`PUT ${url('phone')}`]: () => new Promise(() => {}),
      },
    );
    const { user } = renderApp(`/budget/${month}`);
    const open = async (name: string) => {
      await user.click(
        await screen.findByRole('button', {
          name: (spoken) => spoken.endsWith(`target for ${name}`),
        }),
      );
      return within(screen.getByRole('dialog'));
    };
    const closed = () =>
      waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
    const reset = { name: 'Reset to earlier target' };

    const rent = await open('Rent');
    expect(
      rent.getByText(
        'Goes back to £50.00 by the last day of each month, as it was before you changed it in December 2026.',
      ),
    ).toBeInTheDocument();
    await user.click(rent.getByRole('button', reset));
    await waitFor(() => {
      expect(api.sent('DELETE', url('rent'))).toHaveLength(1);
    });
    expect(
      await findByTip(screen.getByTestId('category-Rent'), /^Target £50\.00/),
    ).toBeInTheDocument();
    await closed();
    const rentAgain = await open('Rent');
    expect(rentAgain.queryByRole('button', reset)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await closed();

    const power = await open('Power');
    await user.click(power.getByRole('button', reset));
    expect(await screen.findByText('Nope')).toBeInTheDocument();
    expect(
      await within(screen.getByTestId('category-Power')).findByText('Set target'),
    ).toBeInTheDocument();
    await closed();

    const phone = await open('Phone');
    expect(phone.queryByRole('button', reset)).not.toBeInTheDocument();
    await user.clear(phone.getByLabelText('I need'));
    await user.type(phone.getByLabelText('I need'), '40');
    await user.click(phone.getByRole('button', { name: 'Save' }));
    await closed();
    const phoneAgain = await open('Phone');
    expect(phoneAgain.getByText(/^Goes back to £30\.00/)).toBeInTheDocument();
  }, 30_000);

  it('opens a yearly target with the next date it’s due, once the month is past its last', async () => {
    const [bills] = budget().groups;
    const yearly = {
      kind: 'yearly',
      mode: 'add',
      amount: 60_000,
      repeat: true,
      every: 1,
      unit: 'year',
    };
    const due: Record<string, string> = {
      rent: '2026-11-01',
      power: '2026-12-01',
      phone: '2027-04-01',
    };
    setup(
      budget({
        groups: [
          {
            ...bills,
            categories: bills!.categories.map((category) => ({
              ...category,
              ...(hasText(due[category.id]) && {
                target: 5000,
                targetRule: { ...yearly, dueDate: due[category.id] },
              }),
            })),
          },
        ],
      }),
    );
    const { user } = renderApp(`/budget/${month}`);
    for (const [name, date] of [
      ['Rent', '1 Nov 2027'],
      ['Power', '1 Dec 2026'],
      ['Phone', '1 Apr 2027'],
    ] as const) {
      await user.click(
        await screen.findByRole('button', {
          name: (spoken) => spoken.endsWith(`target for ${name}`),
        }),
      );
      expect(within(screen.getByRole('dialog')).getByLabelText('By')).toHaveValue(date);
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
    }
  });

  it('snoozes a target for the month, says what that does, and wakes it again', async () => {
    const [bills] = budget().groups;
    const monthly = {
      kind: 'monthly',
      mode: 'add',
      amount: 5000,
      dueDate: null,
      repeat: true,
      every: 1,
      unit: 'month',
    };
    const yearly = { ...monthly, kind: 'yearly', amount: 60_000, unit: 'year' };
    const lines = new Map<string, Record<string, unknown>>([
      ['rent', { target: 200_000, targetRule: monthly }],
      ['power', { target: 10_000, targetRule: { ...yearly, dueDate: '2027-05-01' } }],
      [
        'phone',
        { target: 60_000, targetRule: { ...yearly, dueDate: '2026-12-20' }, targetSnoozed: true },
      ],
    ]);
    const api = setup(
      () =>
        budget({
          groups: [
            {
              ...bills,
              categories: bills!.categories.map((category) => ({
                ...category,
                ...lines.get(category.id),
              })),
            },
          ],
        }),
      Object.fromEntries(
        ['rent', 'power', 'phone'].map((id) => [
          `PUT /api/budget/${month}/categories/${id}/target/snooze`,
          ({ body }: { body: { snoozed: boolean } }) => {
            lines.set(id, { ...lines.get(id), targetSnoozed: body.snoozed });
            return { ok: true };
          },
        ]),
      ),
    );
    const { user } = renderApp(`/budget/${month}`);
    const open = async (name: string) => {
      await user.click(
        await screen.findByRole('button', {
          name: (spoken) => spoken.endsWith(`target for ${name}`),
        }),
      );
      return within(screen.getByRole('dialog'));
    };
    const sent = (id: string) =>
      api.bodies('PUT', `/api/budget/${month}/categories/${id}/target/snooze`);

    const rent = await open('Rent');
    expect(
      rent.getByText(/Scheduled payments are still funded\. It’s back as normal in January 2027\./),
    ).toBeInTheDocument();
    await user.click(rent.getByRole('button', { name: 'Snooze in December 2026' }));
    expect(
      await findByTip(
        screen.getByTestId('category-Rent'),
        'Target £50.00 by the last day of each month · snoozed this month',
      ),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(sent('rent')).toEqual([{ snoozed: true }]);
    });
    expect(
      within(screen.getByTestId('category-Rent')).getByTestId('available'),
    ).not.toHaveAttribute('data-tip');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const power = await open('Power');
    expect(
      power.getByText(/The other months up to when it’s due make up the difference\.$/),
    ).toBeInTheDocument();
    await user.click(power.getByRole('button', { name: 'Cancel' }));

    const phone = await open('Phone');
    expect(
      phone.getByText(/^Snoozed, so it asks for no money this month\..*there are no later months/),
    ).toBeInTheDocument();
    await user.click(phone.getByRole('button', { name: 'Stop snoozing in December 2026' }));
    await waitFor(() => {
      expect(sent('phone')).toEqual([{ snoozed: false }]);
    });
    expect(
      await findByTip(screen.getByTestId('category-Phone'), /£600\.00 to add this month$/),
    ).toBeInTheDocument();
  });

  it('says what was moved out of a target, and asks for it again', async () => {
    const [bills] = budget().groups;
    const targetRule = {
      kind: 'monthly',
      mode: 'add',
      amount: 10_000,
      dueDate: null,
      repeat: true,
      every: 1,
      unit: 'month',
    };
    let line: Record<string, unknown> = {
      target: 7000,
      targetFunded: 5000,
      targetGivenUp: 3000,
      targetRule,
    };
    const api = setup(
      () =>
        budget({
          groups: [
            {
              ...bills,
              categories: bills!.categories.map((category) =>
                category.id === 'rent' ? { ...category, ...line } : category,
              ),
            },
          ],
        }),
      {
        [`DELETE /api/budget/${month}/categories/rent/target/given-up`]: () => {
          line = { ...line, target: 10_000, targetGivenUp: 0 };
          return { ok: true };
        },
      },
    );
    const { user } = renderApp(`/budget/${month}`);
    const rent = within(await screen.findByTestId('category-Rent'));
    const target = 'Target £100.00 by the last day of each month';
    expect(
      getByTip(
        screen.getByTestId('category-Rent'),
        `${target} · £20.00 to go · £30.00 given up this month`,
      ),
    ).toBeInTheDocument();

    await user.click(rent.getByRole('button', { name: /target for Rent$/ }));
    const dialog = within(screen.getByRole('dialog'));
    expect(
      dialog.getByText(
        /^You moved this money out, so the target asks for £30\.00 less in December 2026/,
      ),
    ).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Ask for £30.00 again' }));
    expect(
      await findByTip(screen.getByTestId('category-Rent'), `${target} · £50.00 to go`),
    ).toBeInTheDocument();
    expect(api.sent('DELETE', `/api/budget/${month}/categories/rent/target/given-up`)).toHaveLength(
      1,
    );
  });

  it('shows what a longer target will likely ask of a month still to come', async () => {
    const targetRule = {
      kind: 'yearly',
      mode: 'refill',
      amount: 10_000,
      dueDate: '2027-04-01',
      repeat: true,
      every: 1,
      unit: 'year',
    };
    const [bills] = budget().groups;
    const likely = { target: 1334, targetLikely: 833, targetFunded: 0, targetRule };
    setup(
      budget({
        groups: [
          {
            ...bills,
            categories: bills!.categories.map((category) =>
              category.id === 'power' ? { ...category, ...likely } : category,
            ),
          },
        ],
      }),
    );
    renderApp(`/budget/${month}`);
    expect(
      await findByTip(
        await screen.findByTestId('category-Power'),
        'Target £100.00 by 1 Apr each year · £8.33 to add this month',
      ),
    ).toBeInTheDocument();
  });
});
