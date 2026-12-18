import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fillSummary } from '../src/pages/accounts/StatementForm.tsx';
import { account, mockApi, renderApp } from './harness.tsx';

const bank = (provider: string) => ({
  provider,
  status: 'linked',
  institutionId: provider,
  institutionName: provider === 'monzo' ? 'Monzo' : 'Other bank',
  lastSyncedAt: '2026-12-16T08:00:00.000Z',
  accessExpiresAt: null,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('filling gaps from a Monzo export', () => {
  it('says what it did', () => {
    const fill = { added: 2, addedTotal: -4220, deleted: 1, potMoves: 6355, startingBalanceChange: 2220, balance: 8000 };
    expect(fillSummary(fill, 'GBP')).toEqual([
      'Added 2 transactions the app didn’t have, coming to -£42.20.',
      'Changed the starting balance by £22.20, so the balance still matches the bank’s.',
      'The balance is now £80.00.',
      'Left out 1 you’d deleted.',
      'Left out 6355 moves to and from pots from before the app kept them.',
    ]);
    const one = fillSummary({ ...fill, added: 1, addedTotal: -500, potMoves: 1 }, 'GBP');
    expect(one[0]).toBe('Added 1 transaction the app didn’t have, coming to -£5.00.');
    expect(one.at(-1)).toBe('Left out 1 move to and from pots from before the app kept them.');
    expect(fillSummary({ added: 0, addedTotal: 0, deleted: 0, potMoves: 0, startingBalanceChange: 0, balance: 100 }, 'GBP')).toEqual([
      'Nothing was missing.',
      'The balance is now £1.00.',
    ]);
  });

  it('is offered for Monzo accounts, sends the export, and shows the result', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    const api = mockApi({
      'GET /api/accounts': [
        account({ id: 'mz', name: 'Monzo', bank: bank('monzo') }),
        account({ id: 'eb', name: 'Other', bank: bank('enablebanking') }),
      ],
      'GET /api/bank/status': { enabled: true, providers: ['monzo'] },
      'POST /api/accounts/mz/statement': { added: 2, addedTotal: -4220, deleted: 0, potMoves: 0, startingBalanceChange: 0, balance: 8000 },
    });
    const { user } = renderApp('/accounts');
    await user.click(await screen.findByRole('button', { name: 'More for Other' }));
    expect(screen.queryByRole('menuitem', { name: 'Fill gaps from a Monzo export' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'More for Monzo' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Fill gaps from a Monzo export' }));
    const dialog = await screen.findByRole('dialog', { name: 'Fill gaps in Monzo' });
    const add = within(dialog).getByRole('button', { name: 'Add what’s missing' });
    expect(add).toBeDisabled();
    await user.upload(within(dialog).getByLabelText('Monzo export'), new File(['Transaction ID,Date'], 'monzo.csv', { type: 'text/csv' }));
    await user.click(add);
    expect(await within(dialog).findByTestId('statement-result')).toHaveTextContent('Added 2 transactions');
    expect(api.sent('POST', '/api/accounts/mz/statement')[0]?.headers.get('content-type')).toBe('application/json');
    await user.click(within(dialog).getByRole('button', { name: 'OK' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says why it failed', async () => {
    mockApi({
      'GET /api/accounts': [account({ id: 'mz', name: 'Monzo', bank: bank('monzo') })],
      'GET /api/bank/status': { enabled: true, providers: ['monzo'] },
      'POST /api/accounts/mz/statement': { status: 400, body: { error: 'That isn’t a Monzo export.' } },
    });
    const { user } = renderApp('/accounts');
    await user.click(await screen.findByRole('button', { name: 'More for Monzo' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Fill gaps from a Monzo export' }));
    const dialog = await screen.findByRole('dialog', { name: 'Fill gaps in Monzo' });
    await user.upload(within(dialog).getByLabelText('Monzo export'), new File(['x'], 'other.csv', { type: 'text/csv' }));
    await user.click(within(dialog).getByRole('button', { name: 'Add what’s missing' }));
    expect(await screen.findByText('That isn’t a Monzo export.')).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog', { name: 'Fill gaps in Monzo' })).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
