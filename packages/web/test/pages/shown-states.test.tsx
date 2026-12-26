import { addMonths, type BudgetMonth, currentMonth, type Dashboard, type Transaction, type RecurringSummary, required } from '@budget/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { PartAmount } from '#src/pages/AddTransactionPage/HandEntryForm/PartAmount.tsx';
import { AvailableTag } from '#src/pages/BudgetPage/AvailableTag.tsx';
import { BudgetWarnings } from '#src/pages/BudgetPage/BudgetWarnings/BudgetWarnings.tsx';
import { GroupTick } from '#src/pages/BudgetPage/GroupRows/GroupTick.tsx';
import { ReadyToAssign } from '#src/pages/BudgetPage/ReadyToAssign/ReadyToAssign.tsx';
import { LeftNote } from '#src/pages/CategorisePage/LeftNote.tsx';
import { coverSources } from '#src/pages/CoverPage/cover-sources.tsx';
import { BillRisk } from '#src/pages/DashboardPage/BillsAtRisk/BillRisk/BillRisk.tsx';
import { ShortWarning } from '#src/pages/DashboardPage/ForecastSummary/ShortWarning.tsx';
import { MonthPicker } from '#src/pages/ForecastPage/ScenarioPanel/MonthPicker.tsx';
import { type BudgetEntry, describeBudget } from '#src/pages/HistoryPage/describe-budget.tsx';
import { LastSeen } from '#src/pages/RecurringPage/LastSeen.tsx';
import { NextDue } from '#src/pages/RecurringPage/NextDue.tsx';
import { PickAll } from '#src/pages/TransactionsPage/PickAll.tsx';
import { budgetOf, line } from '#test/support/budget-lines.ts';

const textOf = (element: ReactNode) => {
  const { container, unmount } = render(<MemoryRouter>{element}</MemoryRouter>);
  const { textContent } = container;
  unmount();
  return textContent;
};

const NOW = currentMonth();

const tick = () => screen.getByRole('checkbox');

const tagFor = (fields: Parameters<typeof line>[1]) => {
  const { unmount } = render(<AvailableTag category={line('rent', fields)} month={NOW} />);
  const { className, title } = screen.getByTestId('available');
  unmount();
  return { colour: /ant-tag-(red|gold|green|default)/u.exec(className)?.[1], title };
};

const warnings = (month: string, { available = 0, ...fields }: Partial<BudgetMonth> = {}) =>
  textOf(<BudgetWarnings month={month} budget={{ ...budgetOf(month, { Bills: [line('rent', { available })] }), ...fields }} />);

const shown = (amount: number | undefined) => textOf(<ReadyToAssign amount={amount} isOutdated={false} />);

describe('what the Budget page shows', () => {
  it('colours what’s available by whether it’s overspent, left over or nothing', () => {
    expect(tagFor({ available: -1 }).colour).toBe('red');
    expect(tagFor({ available: 1 }).colour).toBe('green');
    expect(tagFor({ available: 0 })).toEqual({ colour: 'default', title: '' });
  });

  it('warns only of what needs doing', () => {
    expect(warnings(NOW)).toBe('');
    expect(warnings(NOW, { available: 500 })).toBe('');
    expect(warnings(NOW, { available: -500 })).toContain('Overspent by £5.00 this month');
    expect(warnings(addMonths(NOW, -1), { available: -500 })).toBe('');
    expect(warnings(NOW, { overspentLastMonth: 700 })).toContain('Overspent by £7.00 last month');
    expect(warnings(NOW, { uncategorised: 1 })).not.toBe('');
  });

  it('says what Ready to Assign means', () => {
    expect(shown(undefined)).toContain('Working it out');
    expect(shown(0)).toContain('All money assigned');
    expect(shown(1)).toContain('Give these pounds a job');
    expect(shown(-1)).toContain('You have assigned more than you have');
  });

  it('ticks a group fully, partly or not at all', () => {
    const ids = ['rent', 'power'];
    const { rerender } = render(<GroupTick name="Bills" ids={ids} count={0} onTick={vi.fn()} />);
    expect(tick()).not.toBeChecked();
    expect(tick()).not.toBePartiallyChecked();
    rerender(<GroupTick name="Bills" ids={ids} count={1} onTick={vi.fn()} />);
    expect(tick()).not.toBeChecked();
    expect(tick()).toBePartiallyChecked();
    rerender(<GroupTick name="Bills" ids={ids} count={2} onTick={vi.fn()} />);
    expect(tick()).toBeChecked();
    expect(tick()).not.toBePartiallyChecked();
    rerender(<GroupTick name="Bills" ids={[]} count={0} onTick={vi.fn()} />);
    expect(tick()).toBeDisabled();
    expect(tick()).not.toBeChecked();
  });
});

const moved = (...amounts: number[]) =>
  describeBudget({
    kind: 'budget',
    how: 'move',
    month: '2026-12',
    changes: amounts.map((amount) => ({ name: amount < 0 ? 'Rent' : 'Games', amount })),
  } as unknown as BudgetEntry).title;

describe('what History says of a budget change', () => {
  it('names where money came from and went, or Ready to Assign', () => {
    expect(moved(500, -500)).toBe('Moved £5.00 from Rent to Games');
    expect(moved(500)).toBe('Moved £5.00 from Ready to Assign to Games');
    expect(moved(-500)).toBe('Moved £5.00 from Rent to Ready to Assign');
  });
});

const bill = (available: number) =>
  textOf(<BillRisk risk={{ name: 'Rent', available, needed: 900, payments: [] } as unknown as Dashboard['billsAtRisk'][number]} />);

describe('what the home page warns of', () => {
  it('says what a category has for its bills, or how far it’s overspent', () => {
    expect(bill(0)).toContain('Has £0.00 for £9.00 of bills');
    expect(bill(-100)).toContain('Overspent by £1.00, with £9.00 of bills to pay');
  });

  it('says when money runs out, and when set-aside money goes first', () => {
    const first = 'You’d be using money set aside';
    expect(textOf(<ShortWarning shortDay="2026-12-20" emptyDay={null} />)).toMatch(
      /^You’d need money set aside for longer targets on [^.]+$/u,
    );
    expect(textOf(<ShortWarning shortDay="2026-12-20" emptyDay="2026-12-24" />)).toMatch(/^Money drops below zero on .*You’d be using/u);
    expect(textOf(<ShortWarning shortDay="2026-12-24" emptyDay="2026-12-24" />)).not.toContain(first);
  });
});

const series = (fields: object) =>
  ({
    id: 'rent',
    name: 'Rent',
    lastDate: null,
    lastAmount: null,
    matched: 0,
    nextDue: null,
    next: null,
    ...fields,
  }) as unknown as RecurringSummary;

const queriedTextOf = (element: ReactNode) => textOf(<QueryClientProvider client={new QueryClient()}>{element}</QueryClientProvider>);

const nextDue = (due: string | null) => textOf(<NextDue series={series({ nextDue: due })} today="2026-12-14" />);

describe('what a scheduled payment’s row shows', () => {
  it('is late only once its day has passed', () => {
    expect(nextDue(null)).toBe('');
    expect(nextDue('2026-12-13')).toContain('Late');
    expect(nextDue('2026-12-14')).not.toContain('Late');
  });

  it('counts the payments it matched', () => {
    const seen = (matched: number) => queriedTextOf(<LastSeen series={series({ matched, lastDate: '2026-12-01', lastAmount: -900 })} />);
    expect(queriedTextOf(<LastSeen series={series({})} />)).toContain('Not seen yet');
    expect(seen(1)).toMatch(/1 match$/u);
    expect(seen(2)).toMatch(/2 matches$/u);
  });
});

const after = () => screen.getByRole('button', { name: 'Month after' });

const before = () => screen.getByRole('button', { name: 'Month before' });

describe('the scenario month picker', () => {
  it('steps a month at a time and stops at both ends', () => {
    const onChange = vi.fn();
    const { rerender } = render(<MonthPicker first="2026-12" value="2026-12" onChange={onChange} />);
    expect(before()).toBeDisabled();
    fireEvent.click(after());
    expect(onChange).toHaveBeenLastCalledWith('2027-01');
    rerender(<MonthPicker first="2026-12" value="2027-02" onChange={onChange} />);
    fireEvent.click(before());
    expect(onChange).toHaveBeenLastCalledWith('2027-01');
    expect(after()).toBeEnabled();
  });
});

const payment = (id: string) => ({ id }) as Transaction;

describe('choosing every transaction shown', () => {
  it('is ticked only when all shown are chosen, and off when none are shown', () => {
    const [first, second] = [payment('a'), payment('b')];
    const { rerender } = render(<PickAll selected={[first]} shownRows={[first, second]} pick={vi.fn()} />);
    expect(tick()).toBePartiallyChecked();
    rerender(<PickAll selected={[first, second]} shownRows={[first, second]} pick={vi.fn()} />);
    expect(tick()).toBeChecked();
    expect(tick()).not.toBePartiallyChecked();
    rerender(<PickAll selected={[]} shownRows={[]} pick={vi.fn()} />);
    expect(tick()).toBeDisabled();
    expect(tick()).not.toBeChecked();
  });
});

describe('the note on a category being chosen', () => {
  it('says what would be left, or how far it would be overspent', () => {
    expect(textOf(<LeftNote left={0} risk={null} />)).toBe('£0.00 left after this');
    expect(textOf(<LeftNote left={-100} risk={null} />)).toContain('Would be £1.00 overspent');
  });
});

const suggested = (left: number) => {
  const actions = { changePart: vi.fn(), removePart: vi.fn(), show: vi.fn(), problems: { parts: [] } };
  const properties = { ...actions, left, pairing: false, index: 0, part: { amount: '' } } as unknown as Parameters<typeof PartAmount>[0];
  const { unmount } = render(<PartAmount {...properties} />);
  const { placeholder } = screen.getByRole<HTMLInputElement>('textbox');
  unmount();
  return placeholder;
};

describe('a part of a split typed in by hand', () => {
  it('suggests what’s left, if anything', () => {
    expect(suggested(250)).toBe('2.50');
    expect(suggested(-250)).toBe('0.00');
  });
});

const due = (categoryId: string) => [{ categoryId, needed: 30, payments: [{ amount: -30 }] }];

describe('where money to cover overspending can come from', () => {
  const budget = budgetOf(NOW, {
    Fun: [line('games', { available: 40 })],
    Bills: [line('power', { available: 100 }), line('water', { available: 0 })],
    Home: [line('sofa', { available: 60 }), line('lamp', { available: 5 })],
  });
  const sources = (readyToAssign: number, billsDue: object[] = []) => {
    const home = required(budget.groups.at(-1));
    const lamp = required(home.categories.at(-1));
    const known = { billsDue } as unknown as Dashboard;
    return coverSources({ budget: { ...budget, readyToAssign }, group: home, line: lamp, known, taking: 50 }).map(({ name }) => name);
  };

  it('lists its own group first and leaves out itself and anything empty', () => {
    expect(sources(0)).toEqual(['sofa', 'games', 'power']);
    expect(sources(10)).toEqual(['sofa', 'Ready to Assign', 'games', 'power']);
  });

  it('puts groups that need their money for bills last', () => {
    expect(sources(0, due('games'))).toEqual(['sofa', 'power', 'games']);
    expect(sources(0, due('sofa'))).toEqual(['sofa', 'games', 'power']);
  });
});
