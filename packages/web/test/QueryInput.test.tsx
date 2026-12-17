import { completeQuery, type QueryField } from '@budget/core';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { QueryInput, suggest } from '../src/components/QueryInput.tsx';
import { searchValues } from '../src/queryValues.ts';
import { account, mockApi, page, renderApp, type ApiRequest } from './harness.tsx';

const values = (field: QueryField) => (field === 'payee' ? ['Bee Barbers', 'Bee Network', 'Tesco', 'Bee Barbers'] : []);
const labels = (text: string, cursor = text.length) => suggest(completeQuery(text, cursor), values).map((item) => item.label);

describe('suggest', () => {
  it('suggests fields, not and a bracket to start, filtered by what’s typed', () => {
    expect(labels('')).toEqual(['payee', 'memo', 'text', 'note', 'tag', 'category', 'account', 'amount']);
    expect(labels('n')).toEqual(['note', 'not']);
    expect(labels('(')).toContain('payee');
    // Nothing to suggest once it's typed in full.
    expect(labels('payee')).toEqual([]);
  });

  it('suggests the field’s operators, then its values, best first and quoted when they need it', () => {
    expect(labels('amount ')).toEqual(['=', '!=', '<', '<=', '>', '>=']);
    expect(labels('direction ')).toEqual(['=', '!=']);
    expect(labels('payee = ')).toEqual(['Bee Barbers', 'Bee Network', 'Tesco']);
    expect(labels('payee = net')).toEqual(['Bee Network']);
    expect(labels('payee = e')).toEqual(['Bee Barbers', 'Bee Network', 'Tesco']);
    expect(labels('payee = tes')).toEqual(['Tesco']);
    expect(labels('payee = tesco')).toEqual([]);
    expect(suggest(completeQuery('payee = ', 8), values)[0]?.insert).toBe('"Bee Barbers" ');
    expect(labels('amount = ')).toEqual([]);
  });

  it('suggests and, or and a closing bracket after a clause', () => {
    expect(labels('a ').slice(0, 3)).toEqual(['and', 'or', 'payee']);
    expect(labels('(a ').slice(0, 3)).toEqual(['and', 'or', ')']);
    expect(labels('(a o')).toEqual(['or']);
  });
});

describe('searchValues', () => {
  it('offers each field’s own values', () => {
    const rows = [
      { memo: 'CARD', note: '' },
      { memo: '', note: 'mine' },
    ] as never[];
    const data = {
      payees: [{ name: 'Tesco' }],
      categories: [{ name: 'Rent' }],
      accounts: [account()] as never[],
      tags: [{ tag: 'shop' }],
      rows,
    };
    expect(searchValues('payee', data)).toEqual(['Tesco']);
    expect(searchValues('text', data)).toEqual(['Tesco']);
    expect(searchValues('memo', data)).toEqual(['CARD']);
    expect(searchValues('note', data)).toEqual(['mine']);
    expect(searchValues('category', data)).toEqual(['none', 'Ready to Assign', 'Transfer', 'Split', 'Rent']);
    expect(searchValues('account', data)).toEqual(['Current']);
    expect(searchValues('tag', data)).toEqual(['shop']);
    expect(searchValues('direction', data)).toEqual(['in', 'out']);
    expect(searchValues('date', data)).toHaveLength(1);
    expect(searchValues('amount', data)).toEqual([]);
    expect(searchValues('payee', { rows: [] })).toEqual([]);
    expect(searchValues('category', { rows: [] })).toHaveLength(4);
    expect(searchValues('account', { rows: [] })).toEqual([]);
    expect(searchValues('tag', { rows: [] })).toEqual([]);
  });
});

function Harness({ onSearch }: { onSearch: (query: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <>
      <QueryInput
        value={value}
        valuesFor={values}
        onSearch={(query) => {
          onSearch(query);
          setValue(query);
        }}
      />
      <button onClick={() => setValue('tesco')}>Set from outside</button>
    </>
  );
}

describe('QueryInput', () => {
  it('picks suggestions with the keyboard or the mouse, and searches when you pause', async () => {
    const onSearch = vi.fn();
    const user = userEvent.setup();
    render(<Harness onSearch={onSearch} />);
    const box = screen.getByRole('combobox', { name: 'Search transactions' });
    await user.click(box);
    expect(screen.getAllByRole('option')[0]).toHaveTextContent('payee');
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}{Tab}');
    expect(box).toHaveValue('memo ');
    await user.clear(box);
    await user.type(box, 'pay');
    await user.keyboard('{Enter}');
    expect(box).toHaveValue('payee ');
    await user.keyboard('{ArrowUp}{Enter}');
    expect(box).toHaveValue('payee ~~ ');
    fireEvent.mouseEnter(screen.getByRole('option', { name: /Tesco/ }));
    fireEvent.mouseDown(screen.getByRole('option', { name: /Tesco/ }));
    expect(box).toHaveValue('payee ~~ Tesco ');
    await waitFor(() => expect(onSearch).toHaveBeenCalledWith('payee ~~ Tesco'));
    // Colours each part.
    expect(screen.getByTestId('query-highlight').querySelector('[data-role="field"]')).toHaveTextContent('payee');
    // Escape hides the list until you type again.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    fireEvent.scroll(box);
    await user.click(screen.getByRole('button', { name: 'Set from outside' }));
    expect(box).toHaveValue('tesco');
  });

  it('edits a query for a form, with a label of its own', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<QueryInput value="" label="Query" valuesFor={values} onChange={onChange} />);
    const box = screen.getByRole('combobox', { name: 'Query' });
    await user.type(box, 'bee ');
    await user.keyboard('{Escape}{Enter}');
    await act(() => new Promise((resolve) => setTimeout(resolve, 500)));
    expect(onChange).toHaveBeenLastCalledWith('bee ');
  });

  it('searches on Enter, and says what’s wrong once you pause', async () => {
    const onSearch = vi.fn();
    const user = userEvent.setup();
    render(<Harness onSearch={onSearch} />);
    const box = screen.getByRole('combobox', { name: 'Search transactions' });
    await user.type(box, 'amount > lots');
    expect(await screen.findByRole('alert')).toHaveTextContent('Expected an amount for amount, like 12.50');
    expect(box).toHaveAttribute('aria-invalid', 'true');
    await user.keyboard('{Enter}');
    expect(onSearch).not.toHaveBeenCalled();
    await user.clear(box);
    await user.type(box, 'bee ');
    await user.keyboard('{Escape}{Enter}');
    expect(onSearch).toHaveBeenCalledWith('bee');
    await act(() => new Promise((resolve) => setTimeout(resolve, 500)));
    expect(onSearch).toHaveBeenCalledTimes(1);
    await user.tab();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});

describe('searching the transactions page', () => {
  it('asks the server for the query, and leaves out pending payments meanwhile', async () => {
    const api = mockApi({
      'GET /api/accounts': [account()],
      'GET /api/transactions': (request: ApiRequest) =>
        page(
          request.query.has('q')
            ? []
            : [
                {
                  id: 't1',
                  accountId: 'acc-1',
                  date: '2026-12-01',
                  amount: -100,
                  payee: 'Shop',
                  memo: '',
                  note: '',
                  tags: [],
                  categoryId: null,
                  source: 'bank',
                },
              ],
        ),
      'GET /api/payees': [{ name: 'Tesco', count: 1, lastDate: '2026-12-01' }],
    });
    const { user } = renderApp('/transactions?accountId=acc-1');
    const box = await screen.findByRole('combobox', { name: 'Search transactions' });
    await user.type(box, 'payee = te');
    expect(await screen.findByRole('option', { name: /Tesco/ })).toBeInTheDocument();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(api.requests.some((request) => request.query.get('q') === 'payee = Tesco')).toBe(true));
    await waitFor(() => expect(screen.queryByTestId('transaction-Shop')).not.toBeInTheDocument());
    await user.clear(box);
    expect(await screen.findByTestId('transaction-Shop')).toBeInTheDocument();
  });
});
