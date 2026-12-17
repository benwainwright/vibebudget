import { RULE_DOES_NOTHING } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { account, choose, closeDialog, mockApi, renderApp } from './harness.tsx';

const groups = [{ id: 'g1', name: 'Spending', sortOrder: 1 }];
const categories = [
  { id: 'groceries', groupId: 'g1', name: 'Groceries', sortOrder: 1, hidden: false },
  { id: 'snacks', groupId: 'g1', name: 'Snacks', sortOrder: 2, hidden: false },
];
const londis = {
  id: 'r1',
  name: 'Londis',
  sortOrder: 1,
  enabled: true,
  conditions: [
    { type: 'text', field: 'payee', operator: 'fuzzy', value: 'londis' },
    { type: 'amount', direction: 'outflow', min: 2000, max: 3000 },
  ],
  categoryId: 'groceries',
  payee: null,
};
const coffee = {
  id: 'r2',
  name: 'Coffee',
  sortOrder: 2,
  enabled: false,
  conditions: [{ type: 'text', field: 'payee', operator: 'contains', value: 'coffee' }],
  categoryId: 'snacks',
  payee: null,
};
const tesco = {
  id: 'r3',
  name: 'Tesco',
  sortOrder: 3,
  enabled: true,
  conditions: [{ type: 'text', field: 'payee', operator: 'is', value: 'TESCO STORES 123' }],
  categoryId: null,
  transferAccountId: null,
  payee: 'Tesco',
};

function setup(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Savings' })],
    'GET /api/categories': { groups, categories },
    'GET /api/rules': [londis, coffee, tesco],
    ...extra,
  });
}

describe('RulesPage', () => {
  it('lists rules in order with what they match and set', async () => {
    setup();
    renderApp('/rules');
    const row = await screen.findByTestId('rule-Londis');
    expect(within(row).getByText('Payee roughly matches “londis”')).toBeInTheDocument();
    expect(within(row).getByText('Money out between £20.00 and £30.00')).toBeInTheDocument();
    expect(await within(row).findByText('Groceries')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Move Londis up' })).toBeDisabled();
    expect(within(screen.getByTestId('rule-Tesco')).getByRole('button', { name: 'Move Tesco down' })).toBeDisabled();
    expect(within(screen.getByTestId('rule-Coffee')).getByLabelText('Coffee is on')).not.toBeChecked();
    // A rule can rename the payee instead of categorising.
    expect(within(screen.getByTestId('rule-Tesco')).getByText('Renames to Tesco')).toBeInTheDocument();
  });

  it('edits the name a rule renames payees to', async () => {
    const api = setup({ 'PATCH /api/rules/r3': { ...tesco, payee: 'Tesco Express' } });
    const { user } = renderApp('/rules');
    await user.click(await screen.findByRole('button', { name: 'Edit Tesco' }));
    const form = await screen.findByRole('form', { name: 'Rule' });
    const rename = within(form).getByLabelText('Change payee to');
    expect(rename).toHaveValue('Tesco');
    await user.clear(rename);
    await user.type(rename, 'Tesco Express');
    await user.click(within(form).getByRole('button', { name: 'Save rule' }));
    await waitFor(() => expect(api.sent('PATCH', '/api/rules/r3')[0]?.body).toMatchObject({ payee: 'Tesco Express', categoryId: null }));
  });

  it('reorders, switches off and deletes rules', async () => {
    const api = setup({
      'PUT /api/rules/order': [coffee, londis, tesco],
      'PATCH /api/rules/r1': { ...londis, enabled: false },
      'DELETE /api/rules/r2': { ok: true },
    });
    const { user } = renderApp('/rules');
    await user.click(await screen.findByRole('button', { name: 'Move Londis down' }));
    await waitFor(() => expect(api.sent('PUT', '/api/rules/order')[0]?.body).toEqual({ ids: ['r2', 'r1', 'r3'] }));
    await user.click(screen.getByRole('button', { name: 'Move Coffee up' }));
    await waitFor(() => expect(api.sent('PUT', '/api/rules/order')).toHaveLength(2));
    await user.click(screen.getByLabelText('Londis is on'));
    await waitFor(() => expect(api.sent('PATCH', '/api/rules/r1')[0]?.body).toEqual({ enabled: false }));
    await user.click(screen.getByRole('button', { name: 'Delete Coffee' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(api.sent('DELETE', '/api/rules/r2')).toHaveLength(1));
  });

  it('applies rules to saved transactions', async () => {
    let result = { categorised: 3, linked: 1, renamed: 0 };
    const api = setup({ 'POST /api/rules/apply': () => result });
    const { user } = renderApp('/rules');
    await user.click(await screen.findByRole('button', { name: 'Apply rules' }));
    expect(await screen.findByText('Categorised 3 transactions and linked 1 to recurring transactions')).toBeInTheDocument();
    result = { categorised: 1, linked: 0, renamed: 2 };
    await user.click(screen.getByRole('button', { name: 'Apply rules' }));
    expect(await screen.findByText('Categorised 1 transaction, renamed 2')).toBeInTheDocument();
    expect(api.sent('POST', '/api/rules/apply')).toHaveLength(2);
  });

  it('adds a rule with every kind of condition, after previewing it', async () => {
    const api = setup({
      'GET /api/rules': [],
      'POST /api/rules/preview': (request: { body: { conditions: unknown[] } }) =>
        request.body.conditions.length === 1
          ? {
              count: 12,
              examples: [
                {
                  id: 't1',
                  accountId: 'acc-1',
                  date: '2026-12-01',
                  amount: -2599,
                  payee: 'LONDIS 1234',
                  memo: '',
                  categoryId: null,
                  source: 'bank',
                  recurringId: null,
                },
              ],
            }
          : { count: 0, examples: [] },
      'POST /api/rules': { status: 201, body: londis },
    });
    const { user } = renderApp('/rules');
    expect(await screen.findByText('No rules yet.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    const form = await screen.findByRole('form', { name: 'Rule' });

    // Saving straight away explains what's missing.
    await user.click(within(form).getByRole('button', { name: 'Save rule' }));
    expect(await screen.findByText(/Too small|expected string to have >=1/i)).toBeInTheDocument();
    await user.type(within(form).getByLabelText('Name'), 'Londis');
    await user.click(within(form).getByRole('button', { name: 'Save rule' }));
    expect(await screen.findByText('Enter some text to match')).toBeInTheDocument();

    const first = within(form).getByTestId('condition-0');
    await choose(user, first, 'Field', 'Payee or memo');
    await choose(user, first, 'Match', 'contains');
    await user.type(within(first).getByLabelText('Text'), 'londis');

    await user.click(within(form).getByRole('button', { name: 'Preview matches' }));
    expect(await within(form).findByTestId('match-count')).toHaveTextContent('Matches 12 saved transactions, latest 1 shown');
    expect(within(form).getByText('LONDIS 1234')).toBeInTheDocument();

    // Amount
    await user.click(within(form).getByRole('button', { name: 'Add condition' }));
    const amount = within(form).getByTestId('condition-1');
    await choose(user, amount, 'Type', 'Amount');
    await choose(user, amount, 'Direction', 'Any amount');
    await user.type(within(amount).getByLabelText('From £'), 'abc');
    expect(within(amount).getByText('Not a number')).toBeInTheDocument();
    await user.clear(within(amount).getByLabelText('From £'));
    await user.type(within(amount).getByLabelText('From £'), '-20');
    await user.type(within(amount).getByLabelText('To £'), '30');
    await user.clear(within(amount).getByLabelText('To £'));
    await user.type(within(amount).getByLabelText('To £'), '30.50');

    // Date
    await user.click(within(form).getByRole('button', { name: 'Add condition' }));
    const date = within(form).getByTestId('condition-2');
    await choose(user, date, 'Type', 'Date');
    await user.type(within(date).getByLabelText('From'), '2025-01-01');
    await user.clear(within(date).getByLabelText('From'));
    await user.type(within(date).getByLabelText('From'), '2026-01-01');
    await user.type(within(date).getByLabelText('To'), '2026-12-31');
    await user.clear(within(date).getByLabelText('To'));

    // Day of month
    await user.click(within(form).getByRole('button', { name: 'Add condition' }));
    const day = within(form).getByTestId('condition-3');
    await choose(user, day, 'Type', 'Day of month');
    await user.clear(within(day).getByLabelText('From day'));
    await user.type(within(day).getByLabelText('From day'), '28');
    await user.clear(within(day).getByLabelText('To day'));
    await user.type(within(day).getByLabelText('To day'), '3');

    // Account
    await user.click(within(form).getByRole('button', { name: 'Add condition' }));
    const inAccount = within(form).getByTestId('condition-4');
    await choose(user, inAccount, 'Type', 'Account');
    await choose(user, inAccount, 'Account', 'Savings');

    // One more, then remove it.
    await user.click(within(form).getByRole('button', { name: 'Add condition' }));
    await user.click(within(form).getByRole('button', { name: 'Remove condition 6' }));
    await user.click(within(form).getByLabelText('Rule is on'));

    await user.click(within(form).getByRole('button', { name: 'Preview matches' }));
    expect(await within(form).findByTestId('match-count')).toHaveTextContent(/^Matches 0 saved transactions$/);

    // A rule has to do something.
    await user.click(within(form).getByRole('button', { name: 'Save rule' }));
    expect(await screen.findByText(RULE_DOES_NOTHING)).toBeInTheDocument();
    await choose(user, form, 'Set category to', 'Groceries');
    await user.click(within(form).getByRole('button', { name: 'Save rule' }));
    await waitFor(() => expect(api.sent('POST', '/api/rules')).toHaveLength(1));
    expect(api.sent('POST', '/api/rules')[0]?.body).toEqual({
      name: 'Londis',
      enabled: false,
      categoryId: 'groceries',
      transferAccountId: null,
      payee: null,
      conditions: [
        { type: 'text', field: 'either', operator: 'contains', value: 'londis' },
        { type: 'amount', direction: 'either', min: 2000, max: 3050 },
        { type: 'date', from: '2026-01-01', to: null },
        { type: 'day_of_month', from: 28, to: 3 },
        { type: 'account', accountId: 'acc-2' },
      ],
    });
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Rule' })).not.toBeInTheDocument());
  }, 60_000);

  it('matches an exact amount, and applies a rule as it’s saved', async () => {
    const exact = { ...coffee, id: 'r4', name: 'Netflix', conditions: [{ type: 'amount', direction: 'outflow', min: 1099, max: 1099 }] };
    const api = setup({
      'GET /api/rules': [exact],
      'POST /api/rules': { ...exact, id: 'r5' },
      'POST /api/rules/apply': { categorised: 2, linked: 0, renamed: 0 },
      'POST /api/rules/r5/recategorise': { recategorised: 3 },
    });
    const { user } = renderApp('/rules');
    expect(await screen.findByText('Money out of exactly £10.99')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit Netflix' }));
    let form = await screen.findByRole('form', { name: 'Rule' });
    expect(within(within(form).getByTestId('condition-0')).getByLabelText('£')).toHaveValue('10.99');
    await closeDialog(user);

    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    form = await screen.findByRole('form', { name: 'Rule' });
    await user.type(within(form).getByLabelText('Name'), 'Spotify');
    const amount = within(form).getByTestId('condition-0');
    await choose(user, amount, 'Type', 'Amount');
    await user.type(within(amount).getByLabelText('From £'), '5');
    await choose(user, amount, 'Amount is', 'Exactly');
    expect(within(amount).getByLabelText('£')).toHaveValue('5.00');
    await user.clear(within(amount).getByLabelText('£'));
    await user.type(within(amount).getByLabelText('£'), '11.99');
    await choose(user, amount, 'Amount is', 'Between');
    expect(within(amount).getByLabelText('To £')).toHaveValue('11.99');
    await choose(user, amount, 'Amount is', 'Exactly');
    // Not this amount, or not paid with the payee Tesco.
    await user.click(within(amount).getByRole('checkbox', { name: 'Not' }));
    await user.click(within(form).getByRole('button', { name: 'Add condition' }));
    const second = within(form).getByTestId('condition-1');
    await choose(user, second, 'Join', 'Or');
    await user.type(within(second).getByLabelText('Text'), 'Tesco');
    await choose(user, second, 'Type', 'Account');
    expect(within(second).getByLabelText('Join')).toBeInTheDocument();
    await choose(user, second, 'Type', 'Text');
    await user.type(within(second).getByLabelText('Text'), 'Tesco');
    await choose(user, form, 'Set category to', 'Snacks');
    await user.click(within(form).getByLabelText('Apply to transactions that already have a category'));
    await user.click(within(form).getByRole('button', { name: 'Save and apply' }));
    await waitFor(() => expect(api.sent('POST', '/api/rules/r5/recategorise')).toHaveLength(1));
    expect(api.sent('POST', '/api/rules')[0]?.body).toMatchObject({
      conditions: [
        { type: 'amount', direction: 'outflow', min: 1199, max: 1199, not: true },
        { type: 'text', value: 'Tesco', join: 'or' },
      ],
    });
    expect(await screen.findByText('Categorised 2 transactions, changed the category of 3')).toBeInTheDocument();
  }, 30_000);

  it('edits a rule and reports errors', async () => {
    const api = setup({
      'PATCH /api/rules/r1': { status: 400, body: { error: 'Category not found' } },
      'POST /api/rules/preview': { status: 400, body: { error: 'Bad conditions' } },
      'PUT /api/rules/order': { status: 500, body: { error: 'Reorder failed' } },
    });
    const { user } = renderApp('/rules');
    await user.click(await screen.findByRole('button', { name: 'Edit Londis' }));
    const form = await screen.findByRole('form', { name: 'Rule' });
    expect(within(form).getByLabelText('Name')).toHaveValue('Londis');
    expect(within(within(form).getByTestId('condition-1')).getByLabelText('From £')).toHaveValue('20.00');
    await user.click(within(form).getByRole('button', { name: 'Preview matches' }));
    expect(await within(form).findByText('Bad conditions')).toBeInTheDocument();
    // Clearing a day-of-month field keeps the last number it had.
    const first = within(form).getByTestId('condition-0');
    await choose(user, first, 'Type', 'Day of month');
    await user.clear(within(first).getByLabelText('From day'));
    await user.click(within(form).getByRole('button', { name: 'Save rule' }));
    await waitFor(() => expect(api.sent('PATCH', '/api/rules/r1')).toHaveLength(1));
    expect((api.sent('PATCH', '/api/rules/r1')[0]?.body as { conditions: unknown[] }).conditions[0]).toEqual({
      type: 'day_of_month',
      from: 1,
      to: 31,
    });
    expect(await screen.findByText('Category not found')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Move Londis down' }));
    expect(await screen.findByText('Reorder failed')).toBeInTheDocument();
  }, 30_000);

  it('shows load errors and works before other data loads', async () => {
    mockApi({
      'GET /api/rules': { status: 500, body: { error: 'Rules broke' } },
      'POST /api/rules/apply': { status: 500, body: { error: 'Apply broke' } },
    });
    const { user } = renderApp('/rules');
    expect(await screen.findByText('Rules broke')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Apply rules' }));
    expect(await screen.findByText('Apply broke')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    const form = await screen.findByRole('form', { name: 'Rule' });
    // With no accounts loaded, an account condition starts empty.
    await choose(user, within(form).getByTestId('condition-0'), 'Type', 'Account');
    expect(within(form).getByLabelText('Account', { selector: 'input' })).toHaveValue('');
  });

  it('lists rules before categories and accounts load', async () => {
    mockApi({ 'GET /api/rules': [londis, { ...coffee, conditions: [{ type: 'account', accountId: 'acc-1' }] }] });
    renderApp('/rules');
    expect(await screen.findAllByText('Unknown category')).toHaveLength(2);
    expect(screen.getByText('In a deleted account')).toBeInTheDocument();
  });
});
