import { RULE_DOES_NOTHING } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { account, choose, mockApi, renderApp } from './harness.tsx';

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
  query: 'payee ~~ londis and direction = out and amount >= 20.00 and amount <= 30.00',
  categoryId: 'groceries',
  payee: null,
};
const coffee = {
  id: 'r2',
  name: 'Coffee',
  sortOrder: 2,
  enabled: false,
  query: 'payee ~ coffee',
  categoryId: 'snacks',
  payee: null,
};
const tesco = {
  id: 'r3',
  name: 'Tesco',
  sortOrder: 3,
  enabled: true,
  query: 'payee = "TESCO STORES 123"',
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
    // The query, coloured as the search box colours it.
    expect(within(row).getByText('londis')).toHaveAttribute('data-role', 'value');
    expect(within(row).getByText('direction')).toHaveAttribute('data-role', 'field');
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

  it('adds a rule with a query, after previewing it', async () => {
    const api = setup({
      'GET /api/rules': [],
      'POST /api/rules/preview': (request: { body: { query: string } }) =>
        request.body.query === 'text ~ londis'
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
    expect(await screen.findByText('Enter a query to match transactions with')).toBeInTheDocument();
    expect(within(form).getByRole('button', { name: 'Preview matches' })).toBeDisabled();

    const query = within(form).getByRole('combobox', { name: 'Query' });
    await user.type(query, 'text ~ londis');
    await user.click(within(form).getByRole('button', { name: 'Preview matches' }));
    expect(await within(form).findByTestId('match-count')).toHaveTextContent('Matches 12 saved transactions, latest 1 shown');
    expect(within(form).getByText('LONDIS 1234')).toBeInTheDocument();

    // A query that doesn't read can't be previewed or saved.
    await user.type(query, ' and amount >');
    expect(within(form).getByRole('button', { name: 'Preview matches' })).toBeDisabled();
    await user.click(within(form).getByRole('button', { name: 'Save rule' }));
    expect(await within(form).findAllByText('Expected a value for amount after >')).not.toHaveLength(0);
    await user.type(query, ' 20 and account = Savings');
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
      query: 'text ~ londis and amount > 20 and account = Savings',
    });
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Rule' })).not.toBeInTheDocument());
  }, 60_000);

  it('applies a rule as it’s saved, to transactions that already have a category too', async () => {
    const api = setup({
      'POST /api/rules': { ...coffee, id: 'r5' },
      'POST /api/rules/apply': { categorised: 2, linked: 0, renamed: 0 },
      'POST /api/rules/r5/recategorise': { recategorised: 3 },
    });
    const { user } = renderApp('/rules');
    await user.click(await screen.findByRole('button', { name: 'Add rule' }));
    const form = await screen.findByRole('form', { name: 'Rule' });
    await user.type(within(form).getByLabelText('Name'), 'Spotify');
    await user.type(within(form).getByRole('combobox', { name: 'Query' }), 'not amount = 11.99 or payee = Tesco');
    await choose(user, form, 'Set category to', 'Snacks');
    await user.click(within(form).getByLabelText('Apply to transactions that already have a category'));
    await user.click(within(form).getByRole('button', { name: 'Save and apply' }));
    await waitFor(() => expect(api.sent('POST', '/api/rules/r5/recategorise')).toHaveLength(1));
    expect(api.sent('POST', '/api/rules')[0]?.body).toMatchObject({ query: 'not amount = 11.99 or payee = Tesco' });
    expect(await screen.findByText('Categorised 2 transactions, changed the category of 3')).toBeInTheDocument();
  }, 30_000);

  it('edits a rule and reports errors', async () => {
    const api = setup({
      'PATCH /api/rules/r1': { status: 400, body: { error: 'Category not found' } },
      'POST /api/rules/preview': { status: 400, body: { error: 'Bad query' } },
      'PUT /api/rules/order': { status: 500, body: { error: 'Reorder failed' } },
    });
    const { user } = renderApp('/rules');
    await user.click(await screen.findByRole('button', { name: 'Edit Londis' }));
    const form = await screen.findByRole('form', { name: 'Rule' });
    expect(within(form).getByLabelText('Name')).toHaveValue('Londis');
    const query = within(form).getByRole('combobox', { name: 'Query' });
    expect(query).toHaveValue(londis.query);
    await user.click(within(form).getByRole('button', { name: 'Preview matches' }));
    expect(await within(form).findByText('Bad query')).toBeInTheDocument();
    await user.clear(query);
    await user.type(query, 'day = 3');
    await user.click(within(form).getByRole('button', { name: 'Save rule' }));
    await waitFor(() => expect(api.sent('PATCH', '/api/rules/r1')).toHaveLength(1));
    expect(api.sent('PATCH', '/api/rules/r1')[0]?.body).toMatchObject({ query: 'day = 3' });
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
    // With nothing loaded, there's no account to suggest.
    await user.type(within(form).getByRole('combobox', { name: 'Query' }), 'account = ');
    expect(within(form).queryByRole('option')).not.toBeInTheDocument();
  });

  it('lists rules before categories and accounts load', async () => {
    mockApi({ 'GET /api/rules': [londis, coffee] });
    renderApp('/rules');
    expect(await screen.findAllByText('Unknown category')).toHaveLength(2);
  });
});
