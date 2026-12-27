import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { chooseMore, renderApp, moveItem } from './support/harness.tsx';
import { londis, coffee, setup } from './support/rules-page.tsx';

describe('RulesPage', () => {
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
    expect(
      await screen.findByText('Rules name and categorise payments as your bank sends them.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    const form = await screen.findByRole('form', { name: 'Rule' });
    const statement = within(form).getByRole('combobox', { name: 'Rule' });
    const save = () => user.click(within(form).getByRole('button', { name: 'Add' }));

    await user.click(statement);
    expect(within(form).queryByRole('alert')).not.toBeInTheDocument();
    await save();
    expect(await screen.findByText('Give it a name')).toBeInTheDocument();
    await user.type(within(form).getByLabelText('Name'), 'Londis');
    await save();
    expect(
      await screen.findByText(
        'Start with what the rule does, like set category = Groceries where payee ~ tesco',
      ),
    ).toBeInTheDocument();
    expect(within(form).getByRole('button', { name: 'Preview matches' })).toBeDisabled();

    await user.click(statement);
    await user.keyboard('{ArrowDown}{Enter}{ArrowDown}{Enter}{ArrowDown}{Enter}');
    expect(statement).toHaveValue('set category =');
    expect(within(form).getByRole('option', { name: /Groceries/ })).toBeInTheDocument();
    expect(within(form).queryByRole('option', { name: /Split/ })).not.toBeInTheDocument();
    await user.type(statement, 'Grocerie');
    await user.keyboard('{ArrowDown}{Enter}');
    await user.type(statement, ' where text ~ londis');
    await user.click(within(form).getByRole('button', { name: 'Preview matches' }));
    expect(await within(form).findByTestId('match-count')).toHaveTextContent(
      'Matches 12 saved transactions, latest 1 shown',
    );
    expect(within(form).getByText('LONDIS 1234')).toBeInTheDocument();
    await user.type(statement, ' and amount > 5');
    expect(within(form).queryByTestId('match-count')).not.toBeInTheDocument();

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
    expect(
      await within(form).findAllByText('Expected a value for amount after >'),
    ).not.toHaveLength(0);
    await user.type(statement, ' 20 and account = Savings');
    await user.click(within(form).getByLabelText('Rule is on'));
    await user.click(within(form).getByRole('button', { name: 'Preview matches' }));
    expect(await within(form).findByTestId('match-count')).toHaveTextContent(
      /^Matches 0 saved transactions$/,
    );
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
    await user.type(
      statement,
      'set transfer = savings and payee = Me where not amount = 11.99 or payee = Tesco',
    );
    await user.click(
      within(form).getByLabelText('Apply to transactions that already have a category'),
    );
    await user.click(within(form).getByRole('button', { name: 'Add and apply' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/rules/r9/recategorise')).toHaveLength(1);
    });
    expect(api.sent('POST', '/api/rules')[0]?.body).toMatchObject({
      categoryId: 'transfer',
      transferAccountId: 'acc-2',
      payee: 'Me',
      query: 'not amount = 11.99 or payee = Tesco',
    });
    expect(
      await screen.findByText('Categorised 2 transactions and changed the category of 3'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    const next = await screen.findByRole('form', { name: 'Rule' });
    await user.type(within(next).getByLabelText('Name'), 'Pay');
    await user.type(
      within(next).getByRole('combobox', { name: 'Rule' }),
      'set category = "ready to assign" where payee ~ acme',
    );
    await user.click(within(next).getByRole('button', { name: 'Add' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/rules')).toHaveLength(2);
    });
    expect(api.sent('POST', '/api/rules')[1]?.body).toMatchObject({
      categoryId: 'income',
      transferAccountId: null,
    });
  }, 30_000);

  it('edits a rule and reports errors', async () => {
    const api = setup({
      'PATCH /api/rules/r1': { status: 400, body: { error: 'Category not found' } },
      'POST /api/rules/preview': { status: 400, body: { error: 'Bad query' } },
      'PUT /api/rules/order': { status: 500, body: { error: 'Reorder failed' } },
    });
    const { user } = renderApp('/settings/rules');
    await chooseMore({ user, name: 'Londis', item: 'Edit' });
    const form = await screen.findByRole('form', { name: 'Rule' });
    expect(within(form).getByLabelText('Name')).toHaveValue('Londis');
    const statement = within(form).getByRole('combobox', { name: 'Rule' });
    expect(statement).toHaveValue(`set category = Groceries where ${londis.query}`);
    await user.click(within(form).getByRole('button', { name: 'Preview matches' }));
    expect(await within(form).findByText('Bad query')).toBeInTheDocument();
    await user.type(statement, ' and category = ');
    expect(within(form).getByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('form', { name: 'Rule' })).toBeInTheDocument();
    await user.type(statement, 'Snacks');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/rules/r1')).toHaveLength(1);
    });
    expect(api.sent('PATCH', '/api/rules/r1')[0]?.body).toMatchObject({
      query: `${londis.query} and category = Snacks`,
    });
    expect(await screen.findByText('Category not found')).toBeInTheDocument();
    await moveItem({ user, name: 'Londis', direction: 'down' });
    expect(await screen.findByText('Reorder failed')).toBeInTheDocument();
  }, 30_000);
});
