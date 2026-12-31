import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { renderApp, transaction, page, type ApiRequest } from './support/harness.tsx';
import { setup } from './support/transactions-page.tsx';

const START = '/transactions?accountId=acc-1';

const noneForNobody = ({ query }: ApiRequest) => page(query.get('q') === 'payee = Nobody' ? [] : [transaction({ payee: 'Landlord' })]);

const open = async ({ path = START, extra = {} }: { path?: string; extra?: Record<string, unknown> } = {}) => {
  const api = setup({ 'POST /api/transactions/bulk': { changed: 2, skipped: [] }, ...extra });
  const { user } = renderApp(path);
  await screen.findByTestId('transaction-Landlord');
  const box = screen.getByRole('combobox', { name: 'Search transactions' });
  const enter = async (text: string) => {
    await user.clear(box);
    await user.click(box);
    await user.paste(text);
    await user.keyboard('{Escape}{Enter}');
  };
  const matching = () => api.sent('GET', '/api/transactions').filter(({ query }) => query.get('limit') === '500');
  return { api, user, box, enter, matching };
};

describe('changing transactions with set in the search box', () => {
  it('asks first, then changes everything that matches in the account shown', async () => {
    const { api, user, enter, matching } = await open();
    await enter('set category = rent and payee = " Home " and memo = "Flat" where payee ~~ land');
    const question = await screen.findByRole('dialog', { name: 'Change 2 transactions?' });
    expect(question).toHaveTextContent(
      'This will set the category to “rent”, set the payee to “Home” and set the memo to “Flat” for everything in Current that matches payee ~~ land. This can’t be undone.',
    );
    expect(matching()[0]?.query.get('q')).toBe('payee ~~ land');
    expect(matching()[0]?.query.get('accountId')).toBe('acc-1');
    expect(api.sent('POST', '/api/transactions/bulk')).toEqual([]);

    await user.click(within(question).getByRole('button', { name: 'Change' }));
    await waitFor(() => {
      expect(api.bodies('POST', '/api/transactions/bulk')).toEqual([
        { ids: ['t1', 't2'], categoryId: 'rent', transferAccountId: null, payee: 'Home', memo: 'Flat' },
      ]);
    });
    expect(await screen.findByText('Changed 2 transactions')).toBeInTheDocument();
  });

  it('adds a rule for future ones only when asked, covering every account', async () => {
    const { api, user, enter } = await open({ extra: { 'POST /api/rules': { id: 'r1' } } });
    await enter('set category = Rent and memo = Flat where payee ~~ land');
    const question = await screen.findByRole('dialog');
    expect(question).toHaveTextContent('The rule covers every account, not only Current.');
    const choice = within(question).getByRole('switch', { name: 'Also add a rule, so future ones get this too' });
    expect(choice).not.toBeChecked();
    await user.click(choice);
    await user.click(within(question).getByRole('button', { name: 'Change' }));
    expect(await screen.findByText('Added the rule Rent: payee ~~ land')).toBeInTheDocument();
    expect(api.bodies('POST', '/api/rules')).toEqual([
      {
        name: 'Rent: payee ~~ land',
        query: 'payee ~~ land',
        categoryId: 'rent',
        transferAccountId: null,
        payee: null,
        memo: 'Flat',
        enabled: true,
      },
    ]);
    expect(api.sent('POST', '/api/transactions/bulk')).toHaveLength(1);

    await enter('set memo = "" where payee ~~ land');
    expect(await screen.findByRole('switch', { name: /Also add a rule/ })).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Change' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/transactions/bulk')).toHaveLength(2);
    });
    expect(api.sent('POST', '/api/rules')).toHaveLength(1);
  });

  it('changes nothing if you cancel, and keeps what you typed', async () => {
    const { api, user, enter, box } = await open();
    await enter('set memo = "" where amount < 0');
    const question = await screen.findByRole('dialog', { name: 'Change 2 transactions?' });
    expect(question).toHaveTextContent('This will clear the memo for');
    await user.click(within(question).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(box).toHaveValue('set memo = "" where amount < 0');
    expect(api.sent('POST', '/api/transactions/bulk')).toEqual([]);
  });

  it('looks where the statement says, or everywhere when no account is chosen', async () => {
    const { enter, matching } = await open({ path: '/transactions?accountId=all' });
    await enter('set category = none where payee = Shop');
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      'This will take off the category for everything in all accounts that matches',
    );
    expect(screen.queryByRole('switch', { name: /Also add a rule/ })).not.toBeInTheDocument();
    expect(matching()[0]?.query.has('accountId')).toBe(false);
  });

  it('follows an account named in the statement, or all of them', async () => {
    const { user, enter, matching } = await open();
    await enter('set payee = Shop where account = Savings');
    const question = await screen.findByRole('dialog');
    expect(question).toHaveTextContent('for everything in Savings that matches');
    expect(question).toHaveTextContent('Also add a rule');
    expect(question).not.toHaveTextContent('The rule covers every account');
    expect(matching()[0]?.query.get('accountId')).toBe('acc-2');
    await user.click(within(question).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await enter('set payee = Shop where account = all');
    expect(await screen.findByRole('dialog')).toHaveTextContent('for everything that matches account = all');
    expect(matching()[1]?.query.has('accountId')).toBe(false);
  });

  it('warns of splits and transfers that would be lost', async () => {
    const rows = [
      transaction({ id: 'a', payee: 'Landlord', categoryId: 'split' }),
      transaction({ id: 'b', categoryId: 'transfer', transferAccountId: 'acc-2' }),
    ];
    const { user, enter } = await open({ extra: { 'GET /api/transactions': page(rows) } });
    await enter('set category = Rent where amount < 0');
    const question = await screen.findByRole('dialog');
    expect(question).toHaveTextContent('1 split transaction will lose the split. 1 transfer will become ordinary spending or income.');
    await user.click(within(question).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await enter('set transfer = Savings where amount < 0');
    const transfer = await screen.findByRole('dialog');
    expect(transfer).toHaveTextContent('record a transfer to or from “Savings” for');
    expect(transfer).not.toHaveTextContent('ordinary');
  });

  it('says what’s wrong instead of asking', async () => {
    const { user, box, enter } = await open({ extra: { 'GET /api/transactions': noneForNobody } });
    await enter('set category = Nowhere where payee = Shop');
    expect(await screen.findByRole('alert')).toHaveTextContent('There’s no category called Nowhere');
    await user.type(box, 's');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await enter('set payee = Home where payee = Nobody');
    expect(await screen.findByRole('alert')).toHaveTextContent('No transactions match, so there’s nothing to change');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
