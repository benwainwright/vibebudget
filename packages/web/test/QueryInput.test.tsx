import { completeQuery, completeStatement } from '@budget/core';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { QueryInput } from '#src/components/domain/rules/QueryInput/QueryInput.tsx';
import { suggest } from '#src/components/domain/rules/QueryInput/suggest.ts';
import type { ValueField } from '#src/components/domain/rules/QueryInput/types.ts';
import { searchValues } from '#src/components/domain/rules/QueryInput/search-values.ts';
import { account, mockApi, page, renderApp, type ApiRequest } from './support/harness.tsx';

const SHOWN = new Map<ValueField, string[]>([
  ['payee', ['Bee Barbers', 'Bee Network', 'Tesco', 'Bee Barbers']],
  ['category', ['Eating out', 'Fun']],
  ['transfer', ['Savings']],
]);
const values = (field: ValueField) => SHOWN.get(field) ?? (field === 'date' || field === 'month' ? searchValues(field, { rows: [] }) : []);
const labels = (text: string) => suggest(completeQuery(text, text.length), values).map((item) => item.label);
const ruleLabels = (text: string) => suggest(completeStatement(text, text.length), values).map((item) => item.label);

describe('suggest', () => {
  it('suggests fields, not and a bracket to start, filtered by what’s typed', () => {
    expect(labels('')).toEqual(['payee', 'memo', 'text', 'note', 'tag', 'payee.tag', 'category', 'account']);
    expect(labels('n')).toEqual(['note', 'not']);
    expect(labels('(')).toContain('payee');
    expect(labels('memo')).toEqual([]);
    expect(labels('payee')).toEqual(['payee.tag']);
  });

  it('suggests the field’s operators, then its values, best first and quoted when they need it', () => {
    expect(labels('amount ')).toEqual(['=', '!=', '<', '<=', '>', '>=', 'in']);
    expect(labels('settled ')).toEqual(['=', '!=']);
    expect(labels('settled = ')).toEqual(['yes', 'no']);
    expect(labels('note ')).toEqual(['=', '!=', '~', '!~', '^', '~~', 'in', 'is empty', 'is not empty']);
    expect(labels('payee = ')).toEqual(['Bee Barbers', 'Bee Network', 'Tesco']);
    expect(labels('payee = net')).toEqual(['Bee Network']);
    expect(labels('payee = e')).toEqual(['Bee Barbers', 'Bee Network', 'Tesco']);
    expect(labels('payee = tes')).toEqual(['Tesco']);
    expect(labels('payee = tesco')).toEqual([]);
    expect(suggest(completeQuery('payee = ', 8), values)[0]?.insert).toBe('"Bee Barbers"');
    expect(labels('amount = ')).toEqual([]);
  });

  it('suggests and, or, a closing bracket and order by after a clause', () => {
    expect(labels('a ').slice(0, 4)).toEqual(['and', 'or', 'order by', 'payee']);
    expect(labels('(a ').slice(0, 4)).toEqual(['and', 'or', ')', 'order by']);
    expect(labels('(a o')).toEqual(['or', 'order by']);
    expect(labels('a order ')).toEqual(['by']);
    expect(labels('a order by ')).toEqual(['date', 'account', 'payee', 'category', 'memo', 'note', 'amount']);
    expect(labels('a order by amount ')).toEqual(['asc', 'desc']);
    expect(labels('a order by amount desc ')).toEqual([]);
  });

  it('suggests testing for empty only for a field that can be', () => {
    expect(labels('note i')).toEqual(['in', 'is empty', 'is not empty']);
    expect(labels('note is ')).toEqual(['empty', 'not empty']);
    expect(labels('note is n')).toEqual(['not empty']);
    expect(labels('note is not ')).toEqual(['empty']);
    expect(labels('note is empty ').slice(0, 2)).toEqual(['and', 'or']);
    expect(labels('amount i')).toEqual(['in']);
    expect(labels('amount is ')).toEqual([]);
  });

  it('suggests a list after in, its values, and a comma or the end of it', () => {
    expect(suggest(completeQuery('category ', 9), values)).toContainEqual(expect.objectContaining({ label: 'in', insert: 'in [' }));
    expect(labels('category in ')).toEqual(['[']);
    expect(labels('category in [')).toEqual(['Eating out', 'Fun']);
    expect(suggest(completeQuery('category in [', 13), values)[0]?.insert).toBe('"Eating out"');
    expect(labels('category in [Fun ')).toEqual([',', ']']);
  });

  it('suggests what a rule sets, then its query', () => {
    expect(ruleLabels('')).toEqual(['set']);
    expect(ruleLabels('set ')).toEqual(['category', 'payee', 'memo', 'transfer']);
    expect(ruleLabels('set category ')).toEqual(['=']);
    expect(ruleLabels('set category = ')).toEqual(['Eating out', 'Fun']);
    expect(ruleLabels('set category = Fun ')).toEqual(['and', 'where']);
    expect(ruleLabels('set category = Fun where pay')).toEqual(['payee', 'payee.tag']);
  });

  it('suggests accounts for the transfer a rule sets, but yes or no for one to search for', () => {
    expect(labels('tr')).toEqual(['transfer']);
    expect(labels('transfer = ')).toEqual(['yes', 'no']);
    expect(ruleLabels('set transfer = ')).toEqual(['Savings']);
    expect(ruleLabels('set transfer = Savings where transfer = ')).toEqual(['yes', 'no']);
  });
});

describe('searchValues', () => {
  it('offers each field’s own values', () => {
    const rows = [
      { memo: 'CARD', note: '' },
      { memo: '', note: 'mine' },
    ] as never[];
    const data = {
      payees: [{ name: 'Tesco', tags: ['shop', 'big'] }, { name: 'Bar', tags: ['shop'] }, { name: 'Old' }],
      categories: [{ name: 'Rent' }],
      accounts: [account()] as never[],
      tags: [{ tag: 'shop' }],
      rows,
    };
    expect(searchValues('payee', data)).toEqual(['Tesco', 'Bar', 'Old']);
    expect(searchValues('text', data)).toEqual(['Tesco', 'Bar', 'Old']);
    expect(searchValues('payee.tag', data)).toEqual(['big', 'shop']);
    expect(searchValues('payee.tag', { rows: [] })).toEqual([]);
    expect(searchValues('memo', data)).toEqual(['CARD']);
    expect(searchValues('note', data)).toEqual(['mine']);
    expect(searchValues('category', data)).toEqual(['none', 'Ready to Assign', 'Transfer', 'Split', 'Rent']);
    expect(searchValues('account', data)).toEqual(['all', 'Current']);
    expect(searchValues('tag', data)).toEqual(['shop']);
    expect(searchValues('direction', data)).toEqual(['in', 'out']);
    expect(searchValues('date', data)).toContain('last month');
    expect(searchValues('month', data)).toEqual(['this month', 'last month', 'next month', expect.stringMatching(/^\d{4}-\d{2}$/)]);
    expect(
      searchValues('transfer', { ...data, accounts: [account(), account({ id: 'old', name: 'Old', closed: true })] as never[] }),
    ).toEqual(['Current']);
    expect(searchValues('schedule', { ...data, schedules: [{ name: 'Rent' }] })).toEqual(['none', 'Rent']);
    expect(searchValues('schedule', data)).toEqual(['none']);
    expect(searchValues('transfer', { rows: [] })).toEqual([]);
    expect(searchValues('amount', data)).toEqual([]);
    expect(searchValues('payee', { rows: [] })).toEqual([]);
    expect(searchValues('category', { rows: [] })).toHaveLength(4);
    expect(searchValues('account', { rows: [] })).toEqual(['all']);
    expect(searchValues('tag', { rows: [] })).toEqual([]);
  });
});

function Harness({ onSearch }: { readonly onSearch: (query: string) => void }) {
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
      <button
        onClick={() => {
          setValue('tesco');
        }}
      >
        Set from outside
      </button>
    </>
  );
}

describe('QueryInput', () => {
  it('offers a calendar for a date, opening on the one typed so far', async () => {
    const user = userEvent.setup();
    render(<Harness onSearch={() => undefined} />);
    const box = screen.getByRole('combobox', { name: 'Search transactions' });
    await user.type(box, 'date >= 2026-03-04');
    const calendar = screen.getByRole('group', { name: 'Pick a date' });
    expect(calendar).toHaveTextContent('March 2026');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.click(within(calendar).getByRole('button', { name: 'Next month' }));
    expect(calendar).toHaveTextContent('April 2026');
    await user.click(within(calendar).getByRole('button', { name: 'Previous month' }));
    await user.click(within(calendar).getByRole('button', { name: 'Previous month' }));
    expect(calendar).toHaveTextContent('February 2026');
    await user.click(calendar.querySelector(':scope td[title="2026-02-14"] .ant-picker-cell-inner') as HTMLElement);
    expect(box).toHaveValue('date >= 2026-02-14');
    expect(box).toHaveFocus();
    expect(screen.queryByRole('group', { name: 'Pick a date' })).not.toBeInTheDocument();
    await user.clear(box);
    await user.type(box, 'date >= last w');
    expect(screen.getByRole('group', { name: 'Pick a date' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'last week' })).toBeInTheDocument();
    await user.keyboard('{ArrowDown}{Enter}');
    expect(box).toHaveValue('date >= last week');
    await user.type(box, ' and month = this');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(box).toHaveValue('date >= last week and month = this month');
    await user.clear(box);
    await user.type(box, 'date >= 2026-02-14 ');
    await user.type(box, 'and date in [[');
    expect(screen.getByRole('group', { name: 'Pick a date' })).toHaveTextContent(
      new Date().toLocaleString('en-GB', { month: 'long', year: 'numeric' }),
    );
    const today = new Date().toISOString().slice(0, 10);
    await user.click(
      screen
        .getByRole('group', { name: 'Pick a date' })
        .querySelector(`td[title="${CSS.escape(today)}"] .ant-picker-cell-inner`) as HTMLElement,
    );
    expect(box).toHaveValue(`date >= 2026-02-14 and date in [${today}`);
  });

  it('picks suggestions with the keyboard or the mouse, and searches when you pause', async () => {
    const onSearch = vi.fn();
    const user = userEvent.setup();
    render(<Harness onSearch={onSearch} />);
    const box = screen.getByRole('combobox', { name: 'Search transactions' });
    await user.click(box);
    expect(screen.getAllByRole('option')[0]).toHaveTextContent('payee');
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowUp}{Enter}');
    expect(box).toHaveValue('memo');
    await user.clear(box);
    await user.type(box, 'pay');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(box).toHaveValue('payee');
    await user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}{Enter}');
    expect(box).toHaveValue('payee ~~');
    fireEvent.mouseEnter(screen.getByRole('option', { name: /Tesco/ }));
    fireEvent.mouseDown(screen.getByRole('option', { name: /Tesco/ }));
    expect(box).toHaveValue('payee ~~ Tesco');
    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledWith('payee ~~ Tesco');
    });
    await user.clear(box);
    await user.type(box, 'payee=');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(box).toHaveValue('payee= "Bee Barbers"');
    await user.clear(box);
    await user.type(box, 'payee ~~ Tes');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(onSearch).toHaveBeenLastCalledWith('payee ~~ Tes');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByTestId('query-highlight').querySelector('[data-role="field"]')).toHaveTextContent('payee');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    fireEvent.scroll(box);
    await user.click(screen.getByRole('button', { name: 'Set from outside' }));
    expect(box).toHaveValue('tesco');
  });

  it('leaves the cursor at the end of a suggestion, adding a space only as the next one is taken', async () => {
    const user = userEvent.setup();
    render(<Harness onSearch={() => undefined} />);
    const box = screen.getByRole<HTMLInputElement>('combobox', { name: 'Search transactions' });
    await user.type(box, '(');
    const steps = [
      ['category', '(category'],
      ['in', '(category in ['],
      ['Fun', '(category in [Fun'],
      [',', '(category in [Fun,'],
      ['Eating out', '(category in [Fun, "Eating out"'],
      [']', '(category in [Fun, "Eating out"]'],
      [')', '(category in [Fun, "Eating out"])'],
      ['order by', '(category in [Fun, "Eating out"]) order by'],
      ['date', '(category in [Fun, "Eating out"]) order by date'],
    ] as const;
    for (const [label, expected] of steps) {
      fireEvent.mouseDown(screen.getByText(label, { selector: '[role="option"] > span:first-child' }));
      expect(box).toHaveValue(expected);
      expect(box.selectionStart).toBe(expected.length);
    }
  });

  it('keeps what follows apart from a suggestion taken in the middle', async () => {
    const user = userEvent.setup();
    render(<Harness onSearch={() => undefined} />);
    const box = screen.getByRole<HTMLInputElement>('combobox', { name: 'Search transactions' });
    await user.type(box, 'pay = Tesco');
    box.setSelectionRange(3, 3);
    fireEvent.click(box);
    await user.keyboard('{ArrowDown}{Enter}');
    expect(box).toHaveValue('payee = Tesco');
    expect(box.selectionStart).toBe('payee'.length);
  });

  it('lets Tab move on, with suggestions only once something’s typed or asked for', async () => {
    const user = userEvent.setup();
    render(<Harness onSearch={() => undefined} />);
    const box = screen.getByRole('combobox', { name: 'Search transactions' });
    await user.tab();
    expect(box).toHaveFocus();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(box).not.toHaveAttribute('aria-activedescendant');
    await user.keyboard('{ArrowDown}');
    expect(box).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[0]!.id);
    await user.tab();
    expect(box).not.toHaveFocus();
    expect(box).toHaveValue('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('takes a set statement where one is allowed, sending it only when asked to', async () => {
    const [onSearch, onSet] = [vi.fn(), vi.fn()];
    const user = userEvent.setup();
    render(<QueryInput value="" valuesFor={values} onSearch={onSearch} onSet={onSet} />);
    const box = screen.getByRole('combobox', { name: 'Search transactions' });
    const take = async (label: string) => {
      fireEvent.mouseDown(screen.getByText(label, { selector: '[role="option"] > span:first-child' }));
      await user.type(box, ' ');
    };
    await user.type(box, 's');
    await take('set');
    await take('category');
    await take('=');
    await take('Fun');
    await take('where');
    expect(box).toHaveValue('set category = Fun where ');
    expect(screen.queryByText('set', { selector: '[role="option"] > span' })).not.toBeInTheDocument();
    await user.type(box, 'tesco');
    expect(screen.getByTestId('query-highlight').querySelector('[data-role="keyword"]')).toHaveTextContent('set');
    await act(() => new Promise((resolve) => setTimeout(resolve, 500)));
    expect(onSearch).not.toHaveBeenCalled();
    expect(onSet).not.toHaveBeenCalled();
    await user.keyboard('{Escape}{Enter}');
    expect(onSet).toHaveBeenCalledExactlyOnceWith('set category = Fun where tesco');
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    expect(onSet).toHaveBeenCalledTimes(2);
    expect(onSearch).not.toHaveBeenCalled();

    await user.clear(box);
    await user.type(box, 'set');
    expect(screen.getByRole('option', { name: /settled/ })).toBeInTheDocument();
  });

  it('has no use for set where only a search will do', async () => {
    const onSearch = vi.fn();
    const user = userEvent.setup();
    render(<Harness onSearch={onSearch} />);
    await user.type(screen.getByRole('combobox', { name: 'Search transactions' }), 's');
    expect(screen.queryByText('set', { selector: '[role="option"] > span' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Review changes' })).not.toBeInTheDocument();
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
    expect(box).toHaveAccessibleDescription('Expected an amount for amount, like 12.50');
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
  it('asks the server for the query, picks out pending payments itself, and orders by the headings', async () => {
    const api = mockApi({
      'GET /api/accounts': [account()],
      'GET /api/transactions': (request: ApiRequest) =>
        page(
          request.query.get('q')?.startsWith('payee') === true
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
      'GET /api/pending': [
        {
          accountId: 'acc-1',
          importId: 'p1',
          date: '2026-12-02',
          amount: -250,
          payee: 'Coffee',
          memo: '',
          categoryId: null,
          transferAccountId: null,
          chosen: false,
          recurringId: null,
        },
      ],
      'GET /api/payees': [{ name: 'Tesco', count: 1, lastDate: '2026-12-01' }],
    });
    const { user } = renderApp('/transactions?accountId=acc-1');
    expect(await screen.findByTestId('pending-Coffee')).toBeInTheDocument();
    const box = await screen.findByRole('combobox', { name: 'Search transactions' });
    await user.type(box, 'payee = te');
    expect(await screen.findByRole('option', { name: /Tesco/ })).toBeInTheDocument();
    await user.keyboard('{ArrowDown}{Enter}{Enter}');
    await waitFor(() => {
      expect(api.requests.some((request) => request.query.get('q') === 'payee = Tesco')).toBe(true);
    });
    await waitFor(() => {
      expect(screen.queryByTestId('transaction-Shop')).not.toBeInTheDocument();
    });
    expect(screen.queryByTestId('pending-Coffee')).not.toBeInTheDocument();
    await user.clear(box);
    await user.type(box, 'settled = no{Enter}');
    expect(await screen.findByTestId('pending-Coffee')).toBeInTheDocument();
    await user.clear(box);
    await user.keyboard('{Enter}');
    expect(await screen.findByTestId('transaction-Shop')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sort by amount' }));
    await waitFor(() => {
      expect(box).toHaveValue('order by amount asc');
    });
    expect(screen.queryByTestId('pending-Coffee')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sort by amount' }));
    await waitFor(() => {
      expect(box).toHaveValue('order by amount desc');
    });
    await user.click(screen.getByRole('button', { name: 'Sort by date' }));
    await waitFor(() => {
      expect(box).toHaveValue('');
    });
  });

  it('opens a link with a query that doesn’t read, and says so', async () => {
    mockApi({
      'GET /api/accounts': [account()],
      'GET /api/transactions': { status: 400, body: { error: 'Expected a value for payee after =' } },
    });
    renderApp(`/transactions?q=${encodeURIComponent('payee =')}`);
    expect(await screen.findByRole('combobox', { name: 'Search transactions' })).toHaveValue('payee =');
    expect(await screen.findAllByText('Expected a value for payee after =')).not.toHaveLength(0);
  });
});
