import type { Account } from '@budget/core';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { DASHBOARD_SECTIONS, compareText } from '@budget/core';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { Providers } from '#src/app/Providers/Providers.tsx';
import dayjs from 'dayjs';
import { beforeEach, describe, expect, it, vi } from 'bun:test';
import { DateField } from '#src/components/core/DateField/DateField.tsx';
import { useDateField } from '#src/components/core/DateField/useDateField.ts';
import { FileField } from '#src/components/core/FileField/FileField.tsx';
import { useFileField } from '#src/components/core/FileField/useFileField.ts';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { describePageTitle } from '#src/components/features/frame/Layout/page-title.ts';
import { usePageArrival } from '#src/components/features/frame/Layout/usePageArrival.ts';
import { usePageTitle } from '#src/components/features/frame/Layout/usePageTitle.ts';
import { PageTable } from '#src/components/core/PageTable/PageTable.tsx';
import { usePageTable } from '#src/components/core/PageTable/usePageTable.ts';
import { useRangePick } from '#src/lib/useRangePick.ts';
import { listComputerOrder } from '#src/pages/DashboardPage/DashboardSections/computer-order.ts';
import { FakeObserver, watchers } from '#test/support/fake-observer.ts';
import { mockApi, onPhone } from '#test/support/harness.tsx';

function withAccounts({ children }: { readonly children: ReactNode }) {
  return <Providers env="test">{children}</Providers>;
}

const noAccounts = () => mockApi({ 'GET /api/accounts': [] });

describe('usePageTitle', () => {
  beforeEach(noAccounts);

  it('names the tab after the page, until you leave the app', () => {
    const { rerender, unmount } = renderHook(usePageTitle, { initialProps: '/transactions', wrapper: withAccounts });
    expect(document.title).toBe('Transactions · Budget');
    rerender('/settings/payees');
    expect(document.title).toBe('Payees · Budget');
    unmount();
    expect(document.title).toBe('Budget');
  });

  it.each([
    { path: '/', title: 'Home · Budget' },
    { path: '/budget/2026-12', title: 'Budget' },
    { path: '/settings/users', title: 'Users · Budget' },
    { path: '/scheduled/coming-up', title: 'Coming up · Budget' },
    { path: '/review', title: 'Monthly review · Budget' },
    { path: '/settings/accounts/link', title: 'Link Monzo · Budget' },
    { path: '/pots/acc/pot', title: 'Holiday · Budget' },
    { path: '/pots/acc/other', title: 'Budget' },
    { path: '/nowhere', title: 'Budget' },
  ])('calls $path “$title”', ({ path, title }) => {
    expect(describePageTitle(path, [{ name: 'Holiday', pot: { accountId: 'acc', potId: 'pot' } } as Account])).toBe(title);
  });
});

const around = () => screen.getByRole('table').parentElement;
const names = () => screen.getAllByRole('button').map(({ textContent }) => textContent);

describe('usePageArrival', () => {
  beforeEach(noAccounts);

  it('names the tab and starts at the top', () => {
    document.documentElement.scrollTop = 40;
    renderHook(
      () => {
        usePageArrival('/forecast', '/forecast');
      },
      { wrapper: withAccounts },
    );
    expect(document.title).toBe('Forecast · Budget');
    expect(document.documentElement.scrollTop).toBe(0);
  });
});

describe('usePageTable', () => {
  const widths = { table: 900, around: 1000 };

  beforeEach(() => {
    watchers.length = 0;
    vi.stubGlobal('ResizeObserver', FakeObserver);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function widthOf(this: HTMLElement) {
      return this.tagName === 'TABLE' ? widths.table : widths.around;
    });
  });

  it('keeps its headings with the page while it fits, and scrolls by itself when it doesn’t', () => {
    const { unmount } = render(
      <PageTable label="Report table">
        <table aria-label="Report">
          <thead>
            <tr>
              <th>Month</th>
            </tr>
          </thead>
        </table>
      </PageTable>,
    );
    expect(around()).toHaveClass('app-table-page');
    expect(around()).not.toHaveAttribute('tabindex');
    const [watcher] = watchers;
    expect(watcher?.watched).toHaveLength(2);
    widths.table = 1100;
    act(() => {
      watcher?.report([]);
    });
    expect(around()).not.toHaveClass('app-table-page');
    expect(around()).toHaveAttribute('tabindex', '0');
    unmount();
    expect(watcher?.isStopped).toBe(true);
  });

  it('measures nothing without a table', () => {
    render(<PageTable label="Report table">None yet</PageTable>);
    expect(renderHook(usePageTable).result.current.isFitting).toBe(false);
    expect(watchers).toHaveLength(0);
  });
});

describe('useRangePick', () => {
  it('picks everything from the last one picked, in either direction', () => {
    const pick = vi.fn();
    const { result } = renderHook(() => useRangePick({ ids: ['a', 'b', 'c', 'd'], pick }));
    const press = (id: string, picking: Parameters<typeof result.current>[1]) => {
      act(() => {
        result.current(id, picking);
      });
      return pick.mock.lastCall;
    };
    expect(press('b', { isOn: true, isRange: true })).toEqual([['b'], true]);
    expect(press('d', { isOn: true, isRange: true })).toEqual([['b', 'c', 'd'], true]);
    expect(press('a', { isOn: false, isRange: true })).toEqual([['a', 'b', 'c', 'd'], false]);
    expect(press('c', { isOn: true })).toEqual([['c'], true]);
  });

  it('picks only one when the last isn’t shown any more', () => {
    const pick = vi.fn();
    const { result, rerender } = renderHook((ids: string[]) => useRangePick({ ids, pick }), { initialProps: ['a', 'b', 'c'] });
    act(() => {
      result.current('a', { isOn: true });
    });
    rerender(['b', 'c']);
    act(() => {
      result.current('c', { isOn: true, isRange: true });
    });
    expect(pick).toHaveBeenLastCalledWith(['c'], true);
  });
});

describe('useDateField', () => {
  it('gives the date picked, or nothing once it’s cleared', () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useDateField({ onChange }));
    expect(result.current.isPhone).toBe(false);
    result.current.pick(dayjs('2026-12-03'));
    result.current.pick([dayjs('2026-12-04')]);
    result.current.pick(null);
    expect(onChange.mock.calls).toEqual([['2026-12-03'], ['2026-12-04'], ['']]);
  });

  it('leaves dates to the browser on a phone', () => {
    onPhone();
    const onChange = vi.fn();
    render(<DateField label="Date" value="2026-12-03" onChange={onChange} />);
    const date = screen.getByLabelText('Date');
    expect(date).toHaveAttribute('type', 'date');
    fireEvent.change(date, { target: { value: '2026-12-05' } });
    expect(onChange).toHaveBeenCalledWith('2026-12-05');
  });

  it('shows and reads dates the app’s way on a computer, and shows what’s wrong', () => {
    const onChange = vi.fn();
    render(<DateField label="Date" value="2026-12-03" error="Too early" onChange={onChange} />);
    const date = screen.getByLabelText('Date');
    expect(date).toHaveValue('3 Dec 2026');
    expect(screen.getByText('Too early')).toBeInTheDocument();
    fireEvent.change(date, { target: { value: '7/11/2026' } });
    expect(onChange).toHaveBeenLastCalledWith('2026-11-07');
  });
});

describe('useFileField', () => {
  it('opens the browser’s own choice of file from the button', () => {
    const { result } = renderHook(() => useFileField(null));
    expect(() => {
      result.current.open();
    }).not.toThrow();
    const onChoose = vi.fn();
    const { rerender } = render(<FileField label="Statement" description="" accept=".csv" file={null} onChoose={onChoose} />);
    const input = screen.getByLabelText('Statement');
    const click = vi.spyOn(input, 'click');
    fireEvent.click(screen.getByRole('button', { name: 'Choose file for Statement' }));
    expect(click).toHaveBeenCalledOnce();
    expect(screen.getByText('No file chosen')).toBeInTheDocument();
    const file = new File(['a'], 'december.csv');
    rerender(<FileField label="Statement" description="" accept=".csv" file={file} onChoose={onChoose} />);
    expect(screen.getByText('december.csv')).toBeInTheDocument();
  });
});

describe('a panel’s buttons', () => {
  it('come in the same order in every panel', () => {
    const [onCancel, onSave] = [vi.fn(), vi.fn()];
    render(<FormButtons entered={[]} save="Save" onCancel={onCancel} onSave={onSave} extra={<button type="button">Delete</button>} />, {
      wrapper: MemoryRouter,
    });
    expect(names()).toEqual(['Delete', 'Cancel', 'Save']);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSave).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('send the form when there’s nothing else to do', () => {
    render(<FormButtons entered={[]} save="Save" onCancel={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('type', 'submit');
  });
});

describe('the home page’s order on a computer', () => {
  it('starts with what’s recent and coming up', () => {
    const order = listComputerOrder(DASHBOARD_SECTIONS);
    expect(order.slice(0, 2)).toEqual(['uncategorised', 'upcoming']);
    expect(order.at(-1)).toBe('accounts');
    expect([...order].toSorted(compareText)).toEqual([...DASHBOARD_SECTIONS].toSorted(compareText));
  });

  it('is left alone once you’ve arranged it', () => {
    const own = DASHBOARD_SECTIONS.toReversed();
    expect(listComputerOrder(own)).toBe(own);
  });
});
