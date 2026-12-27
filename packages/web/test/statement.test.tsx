import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fillSummary } from '#src/pages/AccountsPage/StatementForm/fill-summary.ts';
import { account, mockApi, renderApp } from './support/harness.tsx';

const bank = {
  status: 'linked',
  lastSyncedAt: '2026-12-16T08:00:00.000Z',
  accessExpiresAt: null,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('filling gaps from a Monzo export', () => {
  it('says what it did', () => {
    const fill = {
      added: 2,
      addedTotal: -4220,
      deleted: 1,
      potMovesAdded: 0,
      potMoves: 6355,
      startingBalanceChange: 2220,
      balance: 8000,
    };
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
    expect(
      fillSummary({ ...fill, deleted: 0, potMoves: 0, potMovesAdded: 6355 }, 'GBP').at(-1),
    ).toBe(
      'Added 6355 earlier moves to and from pots, as transfers to a closed account of their own.',
    );
    expect(fillSummary({ ...fill, deleted: 0, potMoves: 0, potMovesAdded: 1 }, 'GBP').at(-1)).toBe(
      'Added 1 earlier move to and from pots, as transfers to a closed account of their own.',
    );
    expect(
      fillSummary(
        {
          added: 0,
          addedTotal: 0,
          deleted: 0,
          potMovesAdded: 0,
          potMoves: 0,
          startingBalanceChange: 0,
          balance: 100,
        },
        'GBP',
      ),
    ).toEqual(['Nothing was missing.', 'The balance is now £1.00.']);
  });

  it('is offered for linked accounts, sends the export, and shows the result', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    const api = mockApi({
      'GET /api/accounts': [
        account({ id: 'mz', name: 'Monzo', bank }),
        account({ id: 'other', name: 'Other' }),
      ],
      'GET /api/bank/status': { enabled: true },
      'POST /api/accounts/mz/statement': {
        added: 2,
        addedTotal: -4220,
        deleted: 0,
        potMovesAdded: 0,
        potMoves: 0,
        startingBalanceChange: 0,
        balance: 8000,
      },
    });
    const { user } = renderApp('/accounts');
    await user.click(await screen.findByRole('button', { name: 'More for Other' }));
    expect(
      screen.queryByRole('menuitem', { name: 'Fill gaps from a Monzo export' }),
    ).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'More for Monzo' }));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Fill gaps from a Monzo export' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Fill gaps in Monzo' });
    const add = within(dialog).getByRole('button', { name: 'Add' });
    await user.click(add);
    expect(within(dialog).getByText('Choose a file')).toBeInTheDocument();
    await user.upload(
      within(dialog).getByLabelText('Monzo export'),
      new File(['Transaction ID,Date'], 'monzo.csv', { type: 'text/csv' }),
    );
    await user.click(add);
    expect(await within(dialog).findByTestId('statement-result')).toHaveTextContent(
      'Added 2 transactions',
    );
    expect(api.sent('POST', '/api/accounts/mz/statement')[0]?.headers.get('content-type')).toBe(
      'application/json',
    );
    expect(api.sent('POST', '/api/accounts/mz/statement')[0]?.query.get('potMoves')).toBe('true');
    await user.click(within(dialog).getByRole('button', { name: 'OK' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('says why it failed', async () => {
    const api = mockApi({
      'GET /api/accounts': [account({ id: 'mz', name: 'Monzo', bank })],
      'GET /api/bank/status': { enabled: true },
      'POST /api/accounts/mz/statement': {
        status: 400,
        body: { error: 'That isn’t a Monzo export.' },
      },
    });
    const { user } = renderApp('/accounts');
    await user.click(await screen.findByRole('button', { name: 'More for Monzo' }));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Fill gaps from a Monzo export' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Fill gaps in Monzo' });
    await user.upload(
      within(dialog).getByLabelText('Monzo export'),
      new File(['x'], 'other.csv', { type: 'text/csv' }),
    );
    await user.click(
      within(dialog).getByRole('checkbox', { name: 'Add earlier moves to and from pots too' }),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('That isn’t a Monzo export.')).toBeInTheDocument();
    expect(api.sent('POST', '/api/accounts/mz/statement')[0]?.query.get('potMoves')).toBe('false');
    await user.click(
      within(screen.getByRole('dialog', { name: 'Fill gaps in Monzo' })).getByRole('button', {
        name: 'Close',
      }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
