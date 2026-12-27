import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeDialog, choose } from './support/harness.tsx';
import { setUp, existing } from './support/scenarios.tsx';

afterEach(() => vi.unstubAllGlobals());

describe('scenarios', () => {
  it('has the forecast on a page of its own, and still opens it from its old address', async () => {
    const { api } = setUp({ saved: [], routes: {}, path: '/reports?tab=forecast&months=3' });
    expect(await screen.findByRole('heading', { name: 'Forecast' })).toBeInTheDocument();
    expect(await screen.findByText('The budget balances')).toBeInTheDocument();
    expect(api.sent('GET', '/api/reports/forecast').map(({ query }) => query.toString())).toContain(
      'months=3',
    );
    expect(screen.getByRole('link', { name: 'Forecast' })).toHaveAttribute('href', '/forecast');
    expect(screen.queryByLabelText('Forecast of')).not.toBeInTheDocument();
  });

  it('forecasts a scenario instead of the budget, and goes back', async () => {
    const { api, user } = setUp({ saved: [existing()], routes: {}, path: '/forecast?scenario=s1' });
    expect(await screen.findByText('“New job” balances')).toBeInTheDocument();
    expect(
      screen.getByText('This is the scenario “New job”, not your real budget.'),
    ).toBeInTheDocument();
    const asked = () =>
      api.sent('GET', '/api/reports/forecast').map((request) => request.query.toString());
    expect(asked()).toContain('months=12&scenario=s1');
    await choose({ user, container: document.body, label: 'Forecast of', option: 'Your budget' });
    expect(await screen.findByText('The budget balances')).toBeInTheDocument();
    expect(asked().at(-1)).toBe('months=12');
    await choose({ user, container: document.body, label: 'Forecast of', option: 'New job' });
    expect(await screen.findByText('“New job” balances')).toBeInTheDocument();
  });

  it('says when scenarios can’t be read, and still forecasts the budget', async () => {
    const { create, fill, press } = setUp({
      saved: [],
      routes: { 'GET /api/scenarios': { status: 500, body: { error: 'Oh no' } } },
    });
    expect(await screen.findByText('Couldn’t load your scenarios')).toBeInTheDocument();
    expect(await screen.findByText('The budget balances')).toBeInTheDocument();
    await create();
    fill('Name', 'New job');
    await press('Add');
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
    expect(amount('Uncategorised, January 2027')).toBe('£70');
    expect(amount('Uncategorised, December 2026')).toBe('–');
    expect(
      within(table)
        .getAllByRole('button', { expanded: true })
        .map((group) => group.textContent),
    ).toEqual(['Bills', 'Everyday']);
    expect(within(table).getByRole('row', { name: /^Left over £1,950 £920/ })).toBeInTheDocument();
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
    await press('Save');
    expect(dialog()).toHaveTextContent(
      'Changed in this scenario from February 2027 to February 2027',
    );
    await closeDialog(user);
    expect([
      amount('Food, January 2027'),
      amount('Food, February 2027'),
      amount('Food, March 2027'),
    ]).toEqual(['£400', '£450', '£400']);
    expect(
      screen.getByRole('button', { name: 'Food, February 2027: £450.00, £400.00 in your budget' }),
    ).toBeInTheDocument();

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
    await press('Delete target');
    await user.click(
      within(await screen.findByRole('tooltip')).getByRole('button', { name: 'Delete' }),
    );
    expect(dialog()).toHaveTextContent('No target');
    await closeDialog(user);
    expect([amount('Food, April 2027'), amount('Food, May 2027')]).toEqual(['£400', '–']);

    await open('Rent, March 2027');
    await press('Set target');
    await user.click(within(dialog()).getByText('Yearly'));
    expect(within(dialog()).queryByLabelText('Just March 2027')).not.toBeInTheDocument();
    fill('I need', '1200');
    fill('By', '2028-02-28');
    await press('Add');
    expect(dialog()).toHaveTextContent('£100.00 this month');
    await press('Change target');
    await press('Cancel');
    await press('Change target');
    await closeDialog(user);
    await closeDialog(user);

    fill('Name', ' Cheaper food ');
    await press('Add');
    await waitFor(() => {
      expect(
        saved().targets.map((target) => [target.categoryId, target.month, target.amount]),
      ).toEqual([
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
    await press('Save');
    await closeDialog(user);
    expect([amount('Food, February 2027'), amount('Food, March 2027')]).toEqual(['£10', '£400']);
  });

  it('adds payments, changes them and takes them away, saying what is still to fill in', async () => {
    const { create, open, press, remove, fill, amount, dialog, user, saved } = setUp();
    await create();
    await open('Food, February 2027');
    expect(dialog()).toHaveTextContent('None this month.');
    await press('Scheduled payment');
    expect(dialog()).toHaveTextContent(
      'Paid on top of the target, £400.00 by the last day of each month.',
    );
    await press('Add');
    expect(dialog()).toHaveTextContent('Give it a name');
    fill('Name', 'Dog food');
    await press('Add');
    expect(dialog()).toHaveTextContent('Enter an amount');
    fill('Amount', 'lots');
    await press('Add');
    expect(dialog()).toHaveTextContent('Enter an amount');
    fill('Amount', '40');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Clear First payment' }));
    await press('Add');
    expect(dialog()).toHaveTextContent('Choose a date');
    fill('First payment', '2027-02-10');
    fill('Ends', '2027-02-01');
    await press('Add');
    expect(dialog()).toHaveTextContent('It must end after the first payment');
    fill('Ends', '2027-03-31');
    await press('Add');
    expect(screen.getByTestId('payment-Dog food')).toHaveTextContent(
      'Monthly · 10 Feb 2027 · only in this scenario',
    );
    await press('One-off payment');
    await press('Cancel');
    await press('One-off payment');
    fill('Name', 'Bowl');
    fill('Amount', '15');
    fill('Date', '2026-12-01');
    await press('Add');
    expect(dialog()).toHaveTextContent('Scenarios start from today');
    fill('Date', '2027-02-20');
    await press('Add');
    expect(dialog()).toHaveTextContent('Needs £455.00');
    await press('Edit Bowl');
    fill('Amount', '25');
    await press('Save');
    await closeDialog(user);
    expect(
      ['January', 'February', 'March', 'April'].map((month) => amount(`Food, ${month} 2027`)),
    ).toEqual(['£400', '£465', '£440', '£400']);
    await open('Food, February 2027');
    await press('Edit Dog food');
    await closeDialog(user);
    await remove('Bowl');
    await closeDialog(user);

    await open('Holiday, May 2027');
    await press('One-off payment');
    fill('Name', 'Flights');
    fill('Amount', '300');
    await user.click(within(dialog()).getByLabelText('Pay it with what the target saves up'));
    await press('Add');
    await closeDialog(user);
    expect(amount('Holiday, May 2027')).toBe('£100');

    await open('Uncategorised, May 2027');
    expect(dialog()).not.toHaveTextContent('Target');
    await press('One-off payment');
    fill('Name', 'Fine');
    fill('Amount', '60');
    await press('Add');
    expect(dialog()).toHaveTextContent('Needs £130.00');
    await closeDialog(user);

    await press('Add');
    expect(await screen.findByText('Give it a name')).toBeInTheDocument();
    fill('Name', 'Dog');
    await press('Add');
    expect(await screen.findByText('“Dog” balances')).toBeInTheDocument();
    expect(saved().payments).toMatchObject([
      { name: 'Dog food', amount: -4000, until: '2027-03-31', categoryId: 'food' },
      {
        name: 'Flights',
        amount: -30_000,
        frequency: 'once',
        date: '2027-05-01',
        categoryId: 'holiday',
        fromTarget: true,
      },
      { name: 'Fine', amount: -6000, categoryId: null },
    ]);
  });
});
