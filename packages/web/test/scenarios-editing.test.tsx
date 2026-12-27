import { formatDate } from '#src/lib/format.ts';
import { INCOME_CATEGORY_ID, type RecurringTransaction } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Base, standIn } from '#src/pages/ForecastPage/scenario/scenario.ts';
import { addedPayment } from '#src/pages/ForecastPage/ScenarioCell/edited-payment.ts';
import { choose, closeDialog, onPhone } from './support/harness.tsx';
import { base, existing, schedule, setUp, today } from './support/scenarios.tsx';

describe('scenarios editingx', () => {
  afterEach(() => vi.unstubAllGlobals());

  describe('scenarios', () => {
    it('changes the budget’s own payments from a month on, and puts them back', async () => {
      const { create, open, press, remove, fill, amount, dialog, user } = setUp();
      await create();
      await open('Rent, March 2027');
      expect(screen.getByTestId('payment-Water')).toHaveTextContent('Any amount');
      await press('Edit Rent bill');
      expect(dialog()).toHaveTextContent(
        'Takes the place of your real Rent bill from the first payment below.',
      );
      fill('Amount', '1200');
      await press('Save');
      expect(screen.getByTestId('payment-Rent bill')).toHaveTextContent(
        'Monthly · 1 Mar 2027 · changed',
      );
      await press('Edit Rent bill');
      await press('Save');
      await closeDialog(user);
      expect([amount('Rent, February 2027'), amount('Rent, March 2027')]).toEqual([
        '£1,000',
        '£1,200',
      ]);
      await open('Rent, February 2027');
      expect(screen.getByTestId('payment-Rent bill')).toHaveTextContent('stops or changes later');
      await press('Put Rent bill back');
      expect(screen.getByTestId('payment-Rent bill')).toHaveTextContent(
        'Monthly · 1 Feb 2027-£1,000.00',
      );
      await press('Edit Water');
      expect(within(dialog()).getByLabelText('Amount')).toHaveValue('');
      await press('Cancel');
      await remove('Rent bill');
      expect(screen.getByTestId('payment-Rent bill')).toHaveTextContent('removed');
      expect(dialog()).toHaveTextContent('Needs £0.00');
      await closeDialog(user);
      expect([amount('Rent, January 2027'), amount('Rent, February 2027')]).toEqual([
        '£1,000',
        '–',
      ]);
      await open('Rent, December 2026');
      expect(screen.queryByRole('button', { name: 'Edit Deposit' })).not.toBeInTheDocument();
    });

    it('changes a one-off payment of the budget’s', async () => {
      const boiler = schedule({
        id: 'Boiler',
        amount: -20_000,
        anchorDate: '2027-02-03',
        fields: { categoryId: 'rent', frequency: 'once' },
      });
      const { create, open, press, fill, dialog } = setUp({
        saved: [],
        routes: {
          'GET /api/scenarios/base': { ...base, recurring: [...base.recurring, boiler] },
        },
      });
      await create();
      await open('Rent, February 2027');
      await press('Edit Boiler');
      expect(dialog()).not.toHaveTextContent('Takes the place');
      fill('Date', '2027-02-23');
      await press('Save');
      expect(screen.getByTestId('payment-Boiler')).toHaveTextContent(
        'One-off · 23 Feb 2027 · changed',
      );
    });

    it('adds income, changes it and takes it away', async () => {
      const { create, press, remove, fill, dialog, user, saved } = setUp();
      await create();
      expect(screen.getByTestId('income-Salary')).toHaveTextContent(
        `Salary £2,500.00Monthly, next on ${formatDate('2026-12-28')}`,
      );
      expect(screen.queryByTestId('income-Refund')).not.toBeInTheDocument();
      await press('Edit Salary');
      fill('Amount', '2800');
      fill('First payment', '2027-04-28');
      await press('Save');
      const salaries = () => screen.getAllByTestId('income-Salary').map((each) => each.textContent);
      expect(salaries()).toEqual([
        'Salary £2,500.00Monthly, until 1 Apr 2027',
        'Salary £2,800.00Monthly, from 28 Apr 2027',
      ]);
      const raise = within(screen.getAllByTestId('income-Salary')[1] as HTMLElement);
      await user.click(raise.getByRole('button', { name: 'Edit Salary' }));
      fill('First payment', '2026-12-01');
      await press('Save');
      expect(salaries()).toEqual(['Salary £2,800.00Monthly, from 1 Jan 2027']);
      await press('Edit Salary');
      expect(dialog()).toHaveTextContent(`Only counts from today, ${formatDate('2026-12-17')}`);
      await press('Cancel');
      await remove('Salary');
      expect(salaries()).toEqual(['Salary £2,500.00Deleted']);
      await press('Put Salary back');
      await remove('Salary');
      await press('Add income');
      fill('Name', 'Lodger');
      fill('Amount', '500');
      await user.click(within(dialog()).getByLabelText('This is my salary'));
      await choose({ user, container: dialog(), label: 'How often', option: 'Custom' });
      await press('Add');
      expect(screen.getByTestId('income-Lodger')).toHaveTextContent(
        `£500.00Every month, from ${formatDate('2026-12-17')}`,
      );
      await press('Add income');
      fill('Name', 'Old thing');
      fill('Amount', '5');
      fill('First payment', '2026-10-01');
      fill('Ends', '2026-11-01');
      await press('Add');
      expect(screen.getByTestId('income-Old thing')).toHaveTextContent('Nothing more to come');
      await remove('Old thing');
      fill('Name', 'Lodger');
      await press('Add');
      await waitFor(() => {
        expect(saved()).toMatchObject({
          payments: [
            {
              name: 'Lodger',
              amount: 50_000,
              categoryId: INCOME_CATEGORY_ID,
              isSalary: true,
              frequency: 'every 1 months',
            },
          ],
          stopped: [{ recurringId: 'Salary' }],
        });
      });
    });

    it('puts changed income back, and says when there is none', async () => {
      const raise = {
        id: 'p',
        name: 'Pay',
        amount: 1,
        frequency: 'monthly' as const,
        date: '2027-04-28',
        until: null,
        categoryId: null,
      };
      const { user, remove } = setUp({
        saved: [
          existing({
            payments: [{ ...raise, isSalary: true, fromTarget: false, recurringId: 'Salary' }],
            stopped: [{ recurringId: 'Salary', from: '2027-04-01' }],
          }),
        ],
        routes: {
          'GET /api/scenarios/base': {
            ...base,
            recurring: [
              schedule({
                id: 'Salary',
                amount: null,
                anchorDate: '2026-12-28',
                fields: { isSalary: true },
              }),
            ],
          },
        },
        path: '/forecast?scenario=s1',
      });
      await user.click(await screen.findByRole('button', { name: /^Edit scenario/ }));
      await user.click(
        within(await screen.findByTestId('income-Pay')).getByRole('button', {
          name: 'Put Pay back',
        }),
      );
      expect(screen.queryByTestId('income-Pay')).not.toBeInTheDocument();
      expect(screen.getByTestId('income-Salary')).toHaveTextContent('any amount');
      await remove('Salary');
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
      const { user, press, remove, open, fill } = setUp({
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
      await user.click(await screen.findByRole('button', { name: /^Edit scenario/ }));
      await screen.findByTestId('income-Perk');
      await press('Edit Perk');
      await press('Cancel');
      await remove('Perk');
      expect(screen.getByText('No income is scheduled.')).toBeInTheDocument();
      await open('Rent, February 2027');
      await press('Edit Orphan');
      fill('Amount', '2');
      await press('Save');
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
      await press('Cancel');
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
      const { api, user, press, fill, dialog } = setUp({
        saved: [existing()],
        routes: {},
        path: '/forecast?scenario=s1',
      });
      await user.click(await screen.findByRole('button', { name: /^Edit scenario/ }));
      await screen.findByRole('table', { name: 'What each category needs' });
      fill('Name', 'Better job');
      await press('Save');
      expect(await screen.findByText('“Better job” balances')).toBeInTheDocument();
      expect(api.sent('PUT', '/api/scenarios/s1')).toHaveLength(1);
      await user.click(screen.getByRole('button', { name: /^Edit scenario/ }));
      await screen.findByRole('table', { name: 'What each category needs' });
      await press('Delete');
      await press('Cancel');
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
      await user.click(await screen.findByRole('button', { name: /^Edit scenario/ }));
      await screen.findByRole('table', { name: 'What each category needs' });
      await press('Save');
      expect(await screen.findByText('Database is down')).toBeInTheDocument();
      await press('Delete');
      await press('Delete');
      await waitFor(() => {
        expect(screen.getAllByText('Database is down').length).toBeGreaterThan(1);
      });
      expect(await screen.findByLabelText('Forecast of')).toBeInTheDocument();
    });

    it('says when the budget it is laid over can’t be read', async () => {
      const { user } = setUp({
        saved: [],
        routes: { 'GET /api/scenarios/base': { status: 500, body: { error: 'Database is down' } } },
      });
      await user.click(await screen.findByRole('button', { name: 'Add scenario' }));
      expect(await screen.findByText('Couldn’t load your budget')).toBeInTheDocument();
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
    const rent = schedule({
      id: 'Rent bill',
      amount: -100_000,
      anchorDate: '2026-12-28',
    }) as unknown as RecurringTransaction;
    const from = ({
      due,
      date,
      fields = {},
    }: {
      due: string;
      date: string;
      fields?: Partial<RecurringTransaction>;
    }) =>
      standIn({
        schedule: { ...rent, ...fields },
        paymentChange: { due, date, amount: -100_000, splits: [] },
        today,
      }).date;
    expect(from({ due: '2026-12-28', date: '2026-12-28' })).toBe('2026-12-28');
    expect(from({ due: '2026-12-28', date: '2026-12-30' })).toBe('2026-12-28');
    expect(from({ due: '2026-12-17', date: '2026-12-30' })).toBe('2026-12-17');
    expect(from({ due: '2026-12-16', date: '2026-12-30' })).toBe('2026-12-30');
    expect(from({ due: '2026-12-28', date: '2027-01-02' })).toBe('2027-01-02');
    expect(from({ due: '2026-12-28', date: '2026-12-30', fields: { frequency: 'once' } })).toBe(
      '2026-12-30',
    );
  });
});

describe('adding a payment to a scenario', () => {
  const base = { today: '2026-12-17', recurring: [] } as unknown as Base;
  const cell = { base, categoryId: 'food', rule: null };

  it('starts it today in the current month, and on the first in a later one', () => {
    expect(addedPayment('one-off', { ...cell, month: '2026-12' }).payment.date).toBe('2026-12-17');
    expect(addedPayment('one-off', { ...cell, month: '2027-02' }).payment.date).toBe('2027-02-01');
  });

  it('repeats a recurring one monthly', () => {
    expect(addedPayment('recurring', { ...cell, month: '2027-02' })).toMatchObject({
      kind: 'recurring',
      payment: { frequency: 'monthly', categoryId: 'food' },
      replaces: null,
      target: null,
    });
  });
});
