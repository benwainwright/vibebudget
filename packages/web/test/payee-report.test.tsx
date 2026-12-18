import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { presetRange } from '../src/reportRange.ts';
import { mockApi, renderApp } from './harness.tsx';

const row = (payee: string, amounts: number[], count = 1) => ({
  payee,
  amounts,
  total: amounts.reduce((sum, amount) => sum + amount, 0),
  count,
});

describe('spending by payee', () => {
  it('shows what went to each payee by month, finds one, and opens its transactions over the same days', async () => {
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/payees': {
        months: ['2026-11', '2026-12'],
        rows: [row('Tesco', [3000, 500], 3), row('Corner shop', [0, 700])],
      },
      'GET /api/transactions': { items: [], nextCursor: null },
    });
    const { user } = renderApp('/reports?tab=payees&range=last-month');
    const table = await screen.findByRole('table', { name: 'Spending by payee and month' });
    const { from, to } = presetRange('last-month');
    expect(api.sent('GET', '/api/reports/payees').some((request) => request.query.toString() === `from=${from}&to=${to}`)).toBe(true);
    const cells = (payee: string) =>
      within(within(table).getByTestId(`payee-${payee}`))
        .getAllByRole('cell')
        .map((cell) => cell.textContent);
    expect(cells('Tesco')).toEqual(['Tesco', '£30.00', '£5.00', '£35.00', '£17.50', '3']);
    expect(cells('Corner shop')).toEqual(['Corner shop', '–', '£7.00', '£7.00', '£3.50', '1']);

    await user.type(screen.getByLabelText('Find a payee'), 'corner');
    expect(within(table).queryByTestId('payee-Tesco')).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Find a payee'));
    await user.type(screen.getByLabelText('Find a payee'), 'nobody');
    expect(screen.getByText('No payees match.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Find a payee'));

    await user.click(within(await screen.findByTestId('payee-Tesco')).getByRole('link', { name: 'Tesco' }));
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Search transactions' })).toHaveValue(
        `payee = Tesco and date >= ${from} and date <= ${to}`,
      ),
    );
  });

  it('says when nothing was spent, and when the report fails', async () => {
    let fail = false;
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/payees': () =>
        fail ? { status: 400, body: { error: 'A report covers at most 60 months' } } : { months: ['2026-12'], rows: [] },
    });
    const { user } = renderApp('/reports?tab=payees');
    expect(await screen.findByText('No spending between these dates.')).toBeInTheDocument();
    fail = true;
    await user.click(screen.getByRole('button', { name: 'Earlier' }));
    expect(await screen.findByText('A report covers at most 60 months')).toBeInTheDocument();
  });
});
