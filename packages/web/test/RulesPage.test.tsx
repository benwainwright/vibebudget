import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { account, mockApi, renderApp, moveItem, onPhone } from './harness.tsx';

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
  memo: null,
};
const coffee = {
  id: 'r2',
  name: 'Coffee',
  sortOrder: 2,
  enabled: false,
  query: 'payee ~ coffee',
  categoryId: 'snacks',
  payee: null,
  memo: null,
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
  memo: null,
};
const atm = {
  id: 'r4',
  name: 'Cash',
  sortOrder: 4,
  enabled: true,
  query: 'payee ~ atm',
  categoryId: 'transfer',
  transferAccountId: 'acc-2',
  payee: null,
  memo: null,
};
const wages = { ...atm, id: 'r5', name: 'Wages', query: 'payee ~ acme', categoryId: 'income', transferAccountId: null };

function setup(extra: Record<string, unknown> = {}) {
  return mockApi({
    'GET /api/accounts': [account(), account({ id: 'acc-2', name: 'Savings' })],
    'GET /api/categories': { groups, categories },
    'GET /api/rules': [londis, coffee, tesco, atm, wages],
    ...extra,
  });
}

describe('RulesPage', () => {
  it('puts each rule’s switch and buttons under it on a phone', async () => {
    onPhone();
    setup();
    renderApp('/settings/rules');
    const row = await screen.findByTestId('rule-Londis');
    expect(screen.queryByRole('columnheader', { name: 'On' })).not.toBeInTheDocument();
    expect(within(row).getByLabelText('Londis is on')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Edit Londis' })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('lists rules in order, written as what they set and where', async () => {
    setup();
    renderApp('/settings/rules');
    const row = await screen.findByTestId('rule-Londis');
    // Coloured as the search box colours it.
    expect(await within(row).findByText('Groceries')).toHaveAttribute('data-role', 'value');
    expect(within(row).getByText('set')).toHaveAttribute('data-role', 'keyword');
    expect(within(row).getByText('direction')).toHaveAttribute('data-role', 'field');
    expect(row).toHaveTextContent('set category = Groceries where payee ~~ londis and direction = out');
    expect(within(screen.getByTestId('rule-Coffee')).getByLabelText('Coffee is on')).not.toBeChecked();
    expect(screen.getByTestId('rule-Tesco')).toHaveTextContent('set payee = Tesco where payee = "TESCO STORES 123"');
    expect(screen.getByTestId('rule-Cash')).toHaveTextContent('set transfer = Savings where payee ~ atm');
    expect(screen.getByTestId('rule-Wages')).toHaveTextContent('set category = "Ready to Assign" where payee ~ acme');
  });

  it('edits the name a rule renames payees to', async () => {
    const api = setup({ 'PATCH /api/rules/r3': { ...tesco, payee: 'Tesco Express' } });
    const { user } = renderApp('/settings/rules');
    await user.click(await screen.findByRole('button', { name: 'Edit Tesco' }));
    const form = await screen.findByRole('form', { name: 'Rule' });
    const statement = within(form).getByRole('combobox', { name: 'Rule' });
    expect(statement).toHaveValue('set payee = Tesco where payee = "TESCO STORES 123"');
    // Only a rule that sets a category can change ones already set.
    expect(within(form).queryByLabelText('Apply to transactions that already have a category')).not.toBeInTheDocument();
    await user.clear(statement);
    await user.type(statement, 'set payee = "Tesco Express" where payee ~ tesco');
    await user.click(within(form).getByRole('button', { name: 'Save rule' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/rules/r3')[0]?.body).toMatchObject({
        payee: 'Tesco Express',
        categoryId: null,
        transferAccountId: null,
        query: 'payee ~ tesco',
      });
    });
  });

  it('keeps a rule’s own category when another has the same name', async () => {
    const api = setup({
      'GET /api/categories': { groups, categories: [{ ...categories[1], id: 'other', name: 'Snacks', sortOrder: 0 }, ...categories] },
      'PATCH /api/rules/r2': coffee,
    });
    const { user } = renderApp('/settings/rules');
    await user.click(await screen.findByRole('button', { name: 'Edit Coffee' }));
    const form = await screen.findByRole('form', { name: 'Rule' });
    await user.type(within(form).getByRole('combobox', { name: 'Rule' }), ' or payee ~ cafe');
    await user.click(within(form).getByRole('button', { name: 'Save rule' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/rules/r2')[0]?.body).toMatchObject({ categoryId: 'snacks', query: 'payee ~ coffee or payee ~ cafe' });
    });
  });

  it('sets a memo, or clears it with ""', async () => {
    const film = { ...tesco, id: 'r6', name: 'Film', query: 'payee ~ odeon', payee: null, memo: 'Film night' };
    const api = setup({ 'GET /api/rules': [film], 'PATCH /api/rules/r6': film });
    const { user } = renderApp('/settings/rules');
    expect(await screen.findByTestId('rule-Film')).toHaveTextContent('set memo = "Film night" where payee ~ odeon');
    for (const [written, memo] of [
      ['" Date night "', 'Date night'],
      ['""', ''],
    ]) {
      await user.click(screen.getByRole('button', { name: 'Edit Film' }));
      const form = await screen.findByRole('form', { name: 'Rule' });
      const statement = within(form).getByRole('combobox', { name: 'Rule' });
      await user.clear(statement);
      await user.type(statement, `set memo = ${String(written)} where payee ~ odeon`);
      await user.click(within(form).getByRole('button', { name: 'Save rule' }));
      await waitFor(() => {
        expect(api.sent('PATCH', '/api/rules/r6').at(-1)?.body).toMatchObject({ memo, payee: null, categoryId: null });
      });
      await waitFor(() => {
        expect(screen.queryByRole('form', { name: 'Rule' })).not.toBeInTheDocument();
      });
    }
  }, 30_000);

  it('reorders, switches off and deletes rules', async () => {
    const api = setup({
      'PUT /api/rules/order': [coffee, londis, tesco],
      'PATCH /api/rules/r1': { ...londis, enabled: false },
      'DELETE /api/rules/r2': { ok: true },
    });
    const { user } = renderApp('/settings/rules');
    await moveItem(user, 'Londis', 'down');
    await waitFor(() => {
      expect(api.sent('PUT', '/api/rules/order')[0]?.body).toEqual({ ids: ['r2', 'r1', 'r3', 'r4', 'r5'] });
    });
    await moveItem(user, 'Coffee', 'up');
    await waitFor(() => {
      expect(api.sent('PUT', '/api/rules/order')).toHaveLength(2);
    });
    await user.click(screen.getByLabelText('Londis is on'));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/rules/r1')[0]?.body).toEqual({ enabled: false });
    });
    await user.click(screen.getByRole('button', { name: 'Delete Coffee' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(api.sent('DELETE', '/api/rules/r2')).toHaveLength(1);
    });
  });

  it('applies rules to saved transactions', async () => {
    let result = { categorised: 3, linked: 1, renamed: 0, memos: 0 };
    const api = setup({ 'POST /api/rules/apply': () => result });
    const { user } = renderApp('/settings/rules');
    await user.click(await screen.findByRole('button', { name: 'Apply rules' }));
    expect(await screen.findByText('Categorised 3 transactions and linked 1 to recurring transactions')).toBeInTheDocument();
    result = { categorised: 1, linked: 0, renamed: 2, memos: 4 };
    await user.click(screen.getByRole('button', { name: 'Apply rules' }));
    expect(await screen.findByText('Categorised 1 transaction, renamed 2, set the memo of 4')).toBeInTheDocument();
    expect(api.sent('POST', '/api/rules/apply')).toHaveLength(2);
  });

  it('adds a rule written as set … where, after previewing what it matches', async () => {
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
    const { user } = renderApp('/settings/rules');
    expect(await screen.findByText('No rules yet.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    const form = await screen.findByRole('form', { name: 'Rule' });
    const statement = within(form).getByRole('combobox', { name: 'Rule' });
    const save = () => user.click(within(form).getByRole('button', { name: 'Save rule' }));

    // Saving straight away explains what's missing: the name, then what it does.
    await save();
    expect(await screen.findByText(/Too small|expected string to have >=1/i)).toBeInTheDocument();
    await user.type(within(form).getByLabelText('Name'), 'Londis');
    await save();
    expect(await screen.findByText('Start with what the rule does, like set category = Groceries where payee ~ tesco')).toBeInTheDocument();
    expect(within(form).getByRole('button', { name: 'Preview matches' })).toBeDisabled();

    // Suggestions all the way: set, the field, =, a category, where.
    await user.click(statement);
    await user.keyboard('{Tab}{Tab}{Tab}');
    expect(statement).toHaveValue('set category = ');
    expect(within(form).getByRole('option', { name: /Groceries/ })).toBeInTheDocument();
    expect(within(form).queryByRole('option', { name: /Split/ })).not.toBeInTheDocument();
    await user.type(statement, 'Grocerie');
    await user.keyboard('{Tab}');
    await user.type(statement, 'where text ~ londis');
    await user.click(within(form).getByRole('button', { name: 'Preview matches' }));
    expect(await within(form).findByTestId('match-count')).toHaveTextContent('Matches 12 saved transactions, latest 1 shown');
    expect(within(form).getByText('LONDIS 1234')).toBeInTheDocument();
    // They're not what a different query would match.
    await user.type(statement, ' and amount > 5');
    expect(within(form).queryByTestId('match-count')).not.toBeInTheDocument();

    // Names that aren't there, and queries that don't read, are caught before saving.
    await user.clear(statement);
    await user.type(statement, 'set category = Sweets where text ~ londis');
    await save();
    expect(await screen.findByText('There’s no category called Sweets')).toBeInTheDocument();
    await user.clear(statement);
    await user.type(statement, 'set transfer = Pension where text ~ londis');
    await save();
    expect(await screen.findByText('There’s no open account called Pension')).toBeInTheDocument();
    await user.clear(statement);
    await user.type(statement, 'set category = groceries where amount >');
    expect(within(form).getByRole('button', { name: 'Preview matches' })).toBeDisabled();
    await save();
    expect(await within(form).findAllByText('Expected a value for amount after >')).not.toHaveLength(0);
    await user.type(statement, ' 20 and account = Savings');
    await user.click(within(form).getByLabelText('Rule is on'));
    await user.click(within(form).getByRole('button', { name: 'Preview matches' }));
    expect(await within(form).findByTestId('match-count')).toHaveTextContent(/^Matches 0 saved transactions$/);
    await save();
    await waitFor(() => {
      expect(api.sent('POST', '/api/rules')).toHaveLength(1);
    });
    expect(api.sent('POST', '/api/rules')[0]?.body).toEqual({
      name: 'Londis',
      enabled: false,
      categoryId: 'groceries',
      transferAccountId: null,
      payee: null,
      memo: null,
      query: 'amount > 20 and account = Savings',
    });
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: 'Rule' })).not.toBeInTheDocument();
    });
  }, 60_000);

  it('makes transfers and income, and applies a rule as it’s saved, to ones with a category too', async () => {
    const api = setup({
      'POST /api/rules': { ...coffee, id: 'r9' },
      'POST /api/rules/apply': { categorised: 2, linked: 0, renamed: 0, memos: 0 },
      'POST /api/rules/r9/recategorise': { recategorised: 3 },
    });
    const { user } = renderApp('/settings/rules');
    await user.click(await screen.findByRole('button', { name: 'Add rule' }));
    const form = await screen.findByRole('form', { name: 'Rule' });
    await user.type(within(form).getByLabelText('Name'), 'Savings');
    const statement = within(form).getByRole('combobox', { name: 'Rule' });
    await user.type(statement, 'set transfer = savings and payee = Me where not amount = 11.99 or payee = Tesco');
    await user.click(within(form).getByLabelText('Apply to transactions that already have a category'));
    await user.click(within(form).getByRole('button', { name: 'Save and apply' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/rules/r9/recategorise')).toHaveLength(1);
    });
    expect(api.sent('POST', '/api/rules')[0]?.body).toMatchObject({
      categoryId: 'transfer',
      transferAccountId: 'acc-2',
      payee: 'Me',
      query: 'not amount = 11.99 or payee = Tesco',
    });
    expect(await screen.findByText('Categorised 2 transactions, changed the category of 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    const next = await screen.findByRole('form', { name: 'Rule' });
    await user.type(within(next).getByLabelText('Name'), 'Pay');
    await user.type(within(next).getByRole('combobox', { name: 'Rule' }), 'set category = "ready to assign" where payee ~ acme');
    await user.click(within(next).getByRole('button', { name: 'Save rule' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/rules')).toHaveLength(2);
    });
    expect(api.sent('POST', '/api/rules')[1]?.body).toMatchObject({ categoryId: 'income', transferAccountId: null });
  }, 30_000);

  it('edits a rule and reports errors', async () => {
    const api = setup({
      'PATCH /api/rules/r1': { status: 400, body: { error: 'Category not found' } },
      'POST /api/rules/preview': { status: 400, body: { error: 'Bad query' } },
      'PUT /api/rules/order': { status: 500, body: { error: 'Reorder failed' } },
    });
    const { user } = renderApp('/settings/rules');
    await user.click(await screen.findByRole('button', { name: 'Edit Londis' }));
    const form = await screen.findByRole('form', { name: 'Rule' });
    expect(within(form).getByLabelText('Name')).toHaveValue('Londis');
    const statement = within(form).getByRole('combobox', { name: 'Rule' });
    expect(statement).toHaveValue(`set category = Groceries where ${londis.query}`);
    await user.click(within(form).getByRole('button', { name: 'Preview matches' }));
    expect(await within(form).findByText('Bad query')).toBeInTheDocument();
    // Escape closes the suggestions, not the dialog.
    await user.type(statement, ' and category = ');
    expect(within(form).getByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('form', { name: 'Rule' })).toBeInTheDocument();
    await user.type(statement, 'Snacks');
    await user.click(within(form).getByRole('button', { name: 'Save rule' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/rules/r1')).toHaveLength(1);
    });
    expect(api.sent('PATCH', '/api/rules/r1')[0]?.body).toMatchObject({ query: `${londis.query} and category = Snacks` });
    expect(await screen.findByText('Category not found')).toBeInTheDocument();
    await moveItem(user, 'Londis', 'down');
    expect(await screen.findByText('Reorder failed')).toBeInTheDocument();
  }, 30_000);

  it('shows load errors and works before other data loads', async () => {
    mockApi({
      'GET /api/rules': { status: 500, body: { error: 'Rules broke' } },
      'POST /api/rules/apply': { status: 500, body: { error: 'Apply broke' } },
    });
    const { user } = renderApp('/settings/rules');
    expect(await screen.findByText('Rules broke')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Apply rules' }));
    expect(await screen.findByText('Apply broke')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    const form = await screen.findByRole('form', { name: 'Rule' });
    // With nothing loaded, there's no account to suggest.
    await user.type(within(form).getByRole('combobox', { name: 'Rule' }), 'set transfer = ');
    expect(within(form).queryByRole('option')).not.toBeInTheDocument();
  });

  it('lists rules before categories and accounts load, by the ids they have', async () => {
    mockApi({ 'GET /api/rules': [londis, atm] });
    renderApp('/settings/rules');
    expect(await screen.findByTestId('rule-Londis')).toHaveTextContent('set category = groceries where');
    expect(screen.getByTestId('rule-Cash')).toHaveTextContent('set transfer = acc-2 where');
  });
});
