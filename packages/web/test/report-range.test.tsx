import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import dayjs from 'dayjs';
import { buildPickedRange } from '#src/lib/picked-range.ts';
import { buildPresetRange, compareRanges, readRange, stepRange } from '#src/lib/report-range.ts';
import { choose, mockApi, renderApp } from './support/harness.tsx';

const now = new Date('2026-12-18T12:00:00Z');

const read = (query: string) => readRange(new URLSearchParams(query), now);

describe('report ranges', () => {
  it('covers whole months for each preset', () => {
    expect(buildPresetRange('this-month', now)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(buildPresetRange('last-month', now)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(buildPresetRange('3', now)).toEqual({ from: '2026-10-01', to: '2026-12-31' });
    expect(buildPresetRange('this-year', now)).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(buildPresetRange('last-year', now)).toEqual({ from: '2025-01-01', to: '2025-12-31' });
  });

  it('steps whole months by months, and other ranges by days', () => {
    expect(stepRange({ from: '2026-10-01', to: '2026-12-31' }, -1)).toEqual({ from: '2026-07-01', to: '2026-09-30' });
    expect(stepRange({ from: '2026-02-01', to: '2026-02-28' }, 1)).toEqual({ from: '2026-03-01', to: '2026-03-31' });
    expect(stepRange({ from: '2026-12-10', to: '2026-12-16' }, -1)).toEqual({ from: '2026-12-03', to: '2026-12-09' });
    expect(stepRange({ from: '2026-12-10', to: '2026-12-31' }, 1)).toEqual({ from: '2027-01-01', to: '2027-01-22' });
  });

  it('compares finished dates with as many before them', () => {
    expect(compareRanges({ from: '2026-11-01', to: '2026-11-30' }, '2026-12-18')).toEqual({
      before: { from: '2026-10-01', to: '2026-10-31' },
      chosen: { from: '2026-11-01', to: '2026-11-30' },
    });
    expect(compareRanges({ from: '2027-01-01', to: '2027-01-31' }, '2026-12-18').before).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('compares dates that aren’t over with the same part of those before', () => {
    const december = { from: '2026-12-01', to: '2026-12-31' };
    const compare = (today: string, range = december) => compareRanges(range, today);
    expect(compare('2026-12-18')).toEqual({
      before: { from: '2026-11-01', to: '2026-11-18' },
      chosen: { from: '2026-12-01', to: '2026-12-18' },
    });
    expect(compare('2027-02-28', { from: '2027-01-01', to: '2027-12-31' }).before).toEqual({ from: '2026-01-01', to: '2026-02-28' });
    expect(compare('2026-11-30', { from: '2026-10-01', to: '2026-12-31' }).before).toEqual({ from: '2026-07-01', to: '2026-08-31' });
    expect(compare('2026-12-12', { from: '2026-12-10', to: '2026-12-16' })).toEqual({
      before: { from: '2026-12-03', to: '2026-12-05' },
      chosen: { from: '2026-12-10', to: '2026-12-12' },
    });
  });

  it('takes the days picked in the calendar once both ends are', () => {
    const before = { from: '2026-10-01', to: '2026-10-31' };
    expect(buildPickedRange([dayjs('2026-11-03'), dayjs('2026-11-09')], before)).toEqual({ from: '2026-11-03', to: '2026-11-09' });
    expect(buildPickedRange([dayjs('2026-11-03'), null], before)).toEqual(before);
    expect(buildPickedRange(null, { ...before, preset: null } as never)).toEqual(before);
  });

  it('reads the range from the address, a preset when its days are one', () => {
    expect(read('')).toEqual({ from: '2026-01-01', to: '2026-12-31', preset: '12' });
    expect(read('range=last-month')).toEqual({ from: '2026-11-01', to: '2026-11-30', preset: 'last-month' });
    expect(read('range=nonsense').preset).toBe('12');
    expect(read('from=2026-11-01&to=2026-11-30').preset).toBe('last-month');
    expect(read('from=2026-11-03&to=2026-11-09')).toEqual({ from: '2026-11-03', to: '2026-11-09', preset: null });
    expect(read('from=2026-11-09&to=2026-11-03').preset).toBe('12');
    expect(read('from=soon&to=2026-11-03').preset).toBe('12');
  });
});

describe('the reports’ dates', () => {
  it('steps back and forward, keeps the dates across tabs, and shows days of your own', async () => {
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/reports/spending': { months: [], rows: [], income: [] },
      'GET /api/reports/payees': { months: [], rows: [], income: [] },
    });
    const { user } = renderApp('/reports?range=this-year');
    await screen.findByText(/^Nothing was spent or paid in between these dates/);
    const year = buildPresetRange('this-year');
    expect(api.sent('GET', '/api/reports/spending').at(-1)?.query.get('from')).toBe(year.from);

    await user.click(screen.getByRole('button', { name: 'Previous' }));
    const before = stepRange(year, -1);
    await waitFor(() => {
      expect(api.sent('GET', '/api/reports/spending').at(-1)?.query.get('from')).toBe(before.from);
    });
    expect(within(screen.getByLabelText('Dates shown').closest('.ant-select') as HTMLElement).getByText('Last year')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Spending by payee/ }));
    await waitFor(() => {
      expect(api.sent('GET', '/api/reports/payees').at(-1)?.query.get('from')).toBe(before.from);
    });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(api.sent('GET', '/api/reports/payees').at(-1)?.query.get('from')).toBe(year.from);
    });
    await choose({ user, container: document.body, label: 'Dates shown', option: 'This month' });
    await waitFor(() => {
      expect(api.sent('GET', '/api/reports/payees').at(-1)?.query.get('from')).toBe(buildPresetRange('this-month').from);
    });
  });

  it('shows days of your own as such', async () => {
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/reports/spending': { months: [], rows: [], income: [] },
    });
    const { user } = renderApp('/reports?from=2026-11-03&to=2026-11-09');
    await screen.findByText(/^Nothing was spent or paid in between these dates/);
    expect(screen.getByText('Your own dates')).toBeInTheDocument();
    expect(api.sent('GET', '/api/reports/spending').map((request) => request.query.toString())).toContain('from=2026-11-03&to=2026-11-09');
    const asked = api.sent('GET', '/api/reports/spending').length;
    await choose({ user, container: document.body, label: 'Dates shown', option: 'Your own dates' });
    expect(api.sent('GET', '/api/reports/spending')).toHaveLength(asked);

    const [start, end] = screen.getAllByPlaceholderText(/date/i) as [HTMLElement, HTMLElement];
    await user.clear(start);
    await user.type(start, '1 Nov 2026{Enter}');
    await user.clear(end);
    await user.type(end, '20 Nov 2026{Enter}');
    await waitFor(() => {
      expect(api.sent('GET', '/api/reports/spending').map((request) => request.query.toString())).toContain(
        'from=2026-11-01&to=2026-11-20',
      );
    });
  });
});
