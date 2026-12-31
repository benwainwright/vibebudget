import { cellsIn } from '#test/support/finding.ts';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { groupByTag, UNTAGGED } from '#src/components/features/reports/PayeeReport/by-tag.ts';
import { buildPresetRange } from '#src/lib/report-range.ts';
import { mockApi, renderApp } from './support/harness.tsx';

const row = ({ payee, amounts, count = 1 }: { payee: string; amounts: number[]; count?: number }) => ({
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
        months: ['2026-10', '2026-11'],
        rows: [row({ payee: 'Tesco', amounts: [3000, 500], count: 3 }), row({ payee: 'Corner shop', amounts: [0, 700] })],
      },
      'GET /api/transactions': { items: [], nextCursor: null },
    });
    const { user } = renderApp('/reports?tab=payees&range=last-month');
    const table = await screen.findByRole('table', { name: 'Spending by payee and month' });
    const { from, to } = buildPresetRange('last-month');
    expect(api.sent('GET', '/api/reports/payees').some((request) => request.query.toString() === `from=${from}&to=${to}`)).toBe(true);
    const cells = (payee: string) => cellsIn(within(table).getByTestId(`payee-${payee}`)).map((cell) => cell.textContent);
    expect(cells('Tesco')).toEqual(['Tesco', '£30.00', '£5.00', '£35.00', '£17.50', '3']);
    expect(cells('Corner shop')).toEqual(['Corner shop', '–£0.00', '£7.00', '£7.00', '£3.50', '1']);

    await user.type(screen.getByLabelText('Search payees'), 'corner');
    expect(within(table).queryByTestId('payee-Tesco')).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search payees'));
    await user.type(screen.getByLabelText('Search payees'), 'nobody');
    expect(screen.getByText(/^No payees match/)).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search payees'));

    await user.click(within(await screen.findByTestId('payee-Tesco')).getByRole('link', { name: 'Tesco' }));
    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Search transactions' })).toHaveValue(
        `payee = Tesco and date >= ${from} and date <= ${to}`,
      );
    });
  });

  it('adds payees up by their tags, a payee with two in each', () => {
    const tags = new Map([
      ['Tesco', ['food']],
      ['Pub', ['social', 'food']],
    ]);
    expect(
      groupByTag(
        [
          row({ payee: 'Tesco', amounts: [100, 200], count: 2 }),
          row({ payee: 'Pub', amounts: [0, 50] }),
          row({ payee: 'Bus', amounts: [30, 0] }),
          row({ payee: 'Taxi', amounts: [0, 30] }),
        ],
        tags,
      ),
    ).toEqual(
      [
        { name: 'food', query: 'payee.tag = food', amounts: [100, 250], total: 350, count: 3 },
        { name: 'social', query: 'payee.tag = social', amounts: [0, 50], total: 50, count: 1 },
        { name: UNTAGGED, query: null, amounts: [30, 30], total: 60, count: 2 },
      ].toSorted((first, second) => second.total - first.total),
    );
    expect(
      groupByTag(
        [row({ payee: 'A', amounts: [10] }), row({ payee: 'B', amounts: [10] })],
        new Map([
          ['A', ['y']],
          ['B', ['x']],
        ]),
      ).map((line) => line.name),
    ).toEqual(['x', 'y']);
  });

  it('shows spending by payee tag, opening a tag’s transactions', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/payees': [
        { name: 'Tesco', count: 3, lastDate: '2026-12-01', renamedFrom: 0, tags: ['food'] },
        { name: 'Corner shop', count: 1, lastDate: '2026-12-01', renamedFrom: 0, tags: [] },
      ],
      'GET /api/reports/payees': {
        months: ['2026-12'],
        rows: [row({ payee: 'Tesco', amounts: [3500], count: 3 }), row({ payee: 'Corner shop', amounts: [700] })],
      },
      'GET /api/transactions': { items: [], nextCursor: null },
    });
    const { user } = renderApp('/reports?tab=payees&range=this-month');
    await screen.findByRole('table', { name: 'Spending by payee and month' });
    await user.click(screen.getByRole('radio', { name: 'Payee tag' }).closest('label')!);
    const table = await screen.findByRole('table', { name: 'Spending by tag and month' });
    expect(screen.getByText(/counts under each/)).toBeInTheDocument();
    expect(within(table).getByTestId(`tag-${UNTAGGED}`)).toHaveTextContent('£7.00');
    expect(within(within(table).getByTestId(`tag-${UNTAGGED}`)).queryByRole('link')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Search tags'), 'nothing');
    expect(screen.getByText('No tags match “nothing”.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search tags'));
    await user.click(within(await screen.findByRole('table', { name: 'Spending by tag and month' })).getByRole('link', { name: 'food' }));
    const { from, to } = buildPresetRange('this-month');
    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Search transactions' })).toHaveValue(
        `payee.tag = food and date >= ${from} and date <= ${to}`,
      );
    });
  });

  it('waits for the payees’ tags before adding up by them, and says when they couldn’t be loaded', async () => {
    const payees = Promise.withResolvers<unknown>();
    mockApi({
      'GET /api/accounts': [],
      'GET /api/payees': () => payees.promise,
      'GET /api/reports/payees': { months: ['2026-12'], rows: [row({ payee: 'Tesco', amounts: [3500], count: 3 })] },
    });
    const { user } = renderApp('/reports?tab=payees&range=this-month');
    await screen.findByRole('table', { name: 'Spending by payee and month' });
    await user.click(screen.getByRole('radio', { name: 'Payee tag' }).closest('label')!);
    expect(await screen.findByText(/counts under each/)).toBeInTheDocument();
    expect(screen.queryByTestId(`tag-${UNTAGGED}`)).not.toBeInTheDocument();
    expect(screen.queryByText(/^No tags match/)).not.toBeInTheDocument();
    payees.resolve({ status: 500, body: { error: 'Down' } });
    expect(await screen.findByText('Couldn’t load your spending')).toBeInTheDocument();
    expect(screen.queryByTestId(`tag-${UNTAGGED}`)).not.toBeInTheDocument();
  });

  it('says when nothing was spent, and when the report fails', async () => {
    let isFail = false;
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/payees': () =>
        isFail ? { status: 400, body: { error: 'A report covers at most 60 months' } } : { months: ['2026-12'], rows: [] },
    });
    const { user } = renderApp('/reports?tab=payees');
    expect(await screen.findByText(/^Nothing was spent or paid in between these dates/)).toBeInTheDocument();
    isFail = true;
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(await screen.findByText('A report covers at most 60 months')).toBeInTheDocument();
  });
});
