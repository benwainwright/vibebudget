import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'bun:test';
import { chooseMore, mockApi, renderApp, moveItem, onPhone } from './support/harness.tsx';
import { groups, categories, londis, coffee, tesco, atm, setup } from './support/rules-page.tsx';

describe('RulesPage', () => {
  it('puts each rule’s switch and buttons under it on a phone', async () => {
    onPhone();
    setup();
    renderApp('/settings/rules');
    const row = await screen.findByTestId('rule-Londis');
    expect(screen.queryByRole('columnheader', { name: 'On' })).not.toBeInTheDocument();
    expect(within(row).getByLabelText('Londis is on')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'More for Londis' })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('lists rules in order, written as what they set and where', async () => {
    setup();
    renderApp('/settings/rules');
    const row = await screen.findByTestId('rule-Londis');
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
    await chooseMore({ user, name: 'Tesco', item: 'Edit' });
    const form = await screen.findByRole('form', { name: 'Rule' });
    const statement = within(form).getByRole('combobox', { name: 'Rule' });
    expect(statement).toHaveValue('set payee = Tesco where payee = "TESCO STORES 123"');
    expect(within(form).queryByLabelText('Apply to transactions that already have a category')).not.toBeInTheDocument();
    await user.clear(statement);
    await user.type(statement, 'set payee = "Tesco Express" where payee ~ tesco');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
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
    await chooseMore({ user, name: 'Coffee', item: 'Edit' });
    const form = await screen.findByRole('form', { name: 'Rule' });
    await user.type(within(form).getByRole('combobox', { name: 'Rule' }), ' or payee ~ cafe');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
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
      await chooseMore({ user, name: 'Film', item: 'Edit' });
      const form = await screen.findByRole('form', { name: 'Rule' });
      const statement = within(form).getByRole('combobox', { name: 'Rule' });
      await user.clear(statement);
      await user.type(statement, `set memo = ${String(written)} where payee ~ odeon`);
      await user.click(within(form).getByRole('button', { name: 'Save' }));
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
    await moveItem({ user, name: 'Londis', direction: 'down' });
    await waitFor(() => {
      expect(api.sent('PUT', '/api/rules/order')[0]?.body).toEqual({ ids: ['r2', 'r1', 'r3', 'r4', 'r5'] });
    });
    await moveItem({ user, name: 'Coffee', direction: 'up' });
    await waitFor(() => {
      expect(api.sent('PUT', '/api/rules/order')).toHaveLength(2);
    });
    await user.click(screen.getByLabelText('Londis is on'));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/rules/r1')[0]?.body).toEqual({ enabled: false });
    });
    await chooseMore({ user, name: 'Coffee', item: 'Delete' });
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
    expect(await screen.findByText('Categorised 3 transactions and linked 1 to scheduled payments')).toBeInTheDocument();
    result = { categorised: 1, linked: 0, renamed: 2, memos: 4 };
    await user.click(screen.getByRole('button', { name: 'Apply rules' }));
    expect(await screen.findByText('Categorised 1 transaction, renamed 2 and set the memo of 4')).toBeInTheDocument();
    expect(api.sent('POST', '/api/rules/apply')).toHaveLength(2);
  });

  it('leaves the button free while rules are applied, and says so', async () => {
    const answer = Promise.withResolvers<object>();
    const api = setup({ 'POST /api/rules/apply': () => answer.promise });
    const { user } = renderApp('/settings/rules');
    const button = await screen.findByRole('button', { name: 'Apply rules' });
    await user.click(button);
    expect(await screen.findByText('Applying your rules…')).toBeInTheDocument();
    expect(button).toBeEnabled();
    expect(button).not.toHaveClass('ant-btn-loading');
    await user.click(button);
    expect(api.sent('POST', '/api/rules/apply')).toHaveLength(1);
    answer.resolve({ categorised: 0, linked: 0, renamed: 0, memos: 0 });
    expect(await screen.findAllByText('No transactions needed changing')).not.toHaveLength(0);
    await waitFor(() => {
      expect(api.sent('POST', '/api/rules/apply')).toHaveLength(2);
      expect(screen.queryByText('Applying your rules…')).not.toBeInTheDocument();
    });
  });

  it('shows load errors and works before other data loads', async () => {
    mockApi({
      'GET /api/rules': { status: 500, body: { error: 'Rules broke' } },
      'POST /api/rules/apply': { status: 500, body: { error: 'Apply broke' } },
    });
    const { user } = renderApp('/settings/rules');
    expect(await screen.findByText('Couldn’t load your rules')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Apply rules' }));
    expect(await screen.findByText('Apply broke')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    const form = await screen.findByRole('form', { name: 'Rule' });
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
