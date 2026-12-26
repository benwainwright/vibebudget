import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { account, choose, mockApi, renderApp, type ApiRequest } from './support/harness.tsx';

type Payment = Record<string, unknown> & { date: string };
const gym = (date: string, extra: Record<string, unknown> = {}): Payment => ({
  recurringId: 'gym',
  name: 'Gym',
  date,
  due: date,
  amount: -3500,
  status: 'due',
  splits: [],
  usual: { amount: -3500, categoryId: null, isSalary: false },
  ...extra,
});
const PATH = '/scheduled/coming-up';
const LIST = '/api/recurring/upcoming';

function setup(extra: Record<string, unknown> = {}) {
  let all = [gym('2026-12-10', { status: 'late' }), gym('2026-12-24'), gym('2027-01-21'), gym('2027-02-18')];
  return mockApi({
    'GET /api/accounts': [account()],
    'GET /api/categories': { groups: [], categories: [] },
    'GET /api/dashboard': {
      period: { from: '2026-11-27', to: '2026-12-26', fromPay: true },
      billsAtRisk: [],
      billsDue: [],
      upcoming: [],
      toCategorise: [],
      recent: [],
      month: '2026-12',
    },
    [`GET ${LIST}`]: ({ query }: ApiRequest) => all.filter((payment) => payment.date <= (query.get('to') as string)),
    'PUT /api/recurring/gym/changes/2027-01-21': ({ body }: ApiRequest<Partial<Payment>>) => {
      all = all.map((payment) => (payment['due'] === '2027-01-21' ? { ...payment, ...body } : payment));
      return { ok: true };
    },
    'POST /api/recurring/gym/payments/2026-12-10': () => {
      all = all.slice(1);
      return { ok: true };
    },
    'GET /api/recurring/gym/payments/2026-12-10/options': [],
    ...extra,
  });
}
const asked = (api: ReturnType<typeof setup>) => api.sent('GET', LIST).map(({ query }) => [query.get('from'), query.get('to')]);
const lists = () => screen.getAllByTestId('upcoming').map((list) => list.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('everything coming up', () => {
  it('opens from the home page on the next month, by month', async () => {
    const api = setup();
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'View all' }));
    expect(await screen.findByRole('heading', { name: 'December 2026' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'January 2027' })).toBeInTheDocument();
    expect(asked(api).at(-1)).toEqual(['2026-12-22', '2027-01-22']);
    expect(lists()).toEqual(['10 Dec 2026GymOverdue-£35.0024 Dec 2026Gym-£35.00', '21 Jan 2027Gym-£35.00']);
  });

  it('looks further ahead, or between your own dates', async () => {
    const api = setup();
    const { user, container } = renderApp(PATH);
    await screen.findByRole('heading', { name: 'January 2027' });
    await choose({ user, container, label: 'Show', option: 'Next 3 months' });
    expect(await screen.findByRole('heading', { name: 'February 2027' })).toBeInTheDocument();
    expect(screen.getByLabelText('To')).toHaveValue('22 Mar 2027');

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2027-02-01' } });
    await waitFor(() => {
      expect(asked(api).at(-1)).toEqual(['2027-02-01', '2027-03-22']);
    });
    expect(screen.getByTitle('Your own dates')).toBeInTheDocument();
    await choose({ user, container, label: 'Show', option: 'Your own dates' });
    expect(screen.getByLabelText('From')).toHaveValue('1 Feb 2027');
    await choose({ user, container, label: 'Show', option: 'Next week' });
    await waitFor(() => {
      expect(asked(api).at(-1)).toEqual(['2026-12-22', '2026-12-29']);
    });
  });

  it('says what’s wrong with dates it can’t show, keeping the list', async () => {
    const api = setup();
    renderApp(PATH);
    await screen.findByRole('heading', { name: 'January 2027' });
    const typeInto = (label: string, value: string) => {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    };
    fireEvent.click(screen.getByRole('button', { name: 'Clear To' }));
    expect(screen.getByText('Pick both dates')).toBeInTheDocument();
    typeInto('To', '2026-12-01');
    expect(screen.getByText('The first day must come before the last')).toBeInTheDocument();
    typeInto('To', '2040-01-01');
    expect(screen.getByText('Pick dates less than 5 years apart')).toBeInTheDocument();
    typeInto('From', '2026-12-21');
    expect(screen.getByText('Start from today or later')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'January 2027' })).toBeInTheDocument();
    expect(asked(api)).toHaveLength(1);
    typeInto('From', '2039-12-01');
    await waitFor(() => {
      expect(asked(api).at(-1)).toEqual(['2039-12-01', '2040-01-01']);
    });
    expect(screen.queryByText('Start from today or later')).not.toBeInTheDocument();
  });

  it('starts from today when its address is from an earlier day', async () => {
    const api = setup();
    renderApp(`${PATH}?from=2026-12-01&to=2027-02-20`);
    await screen.findByRole('heading', { name: 'February 2027' });
    expect(asked(api)[0]).toEqual(['2026-12-22', '2027-02-20']);
  });

  it('changes one payment, moving it to its new month straight away', async () => {
    const saving = Promise.withResolvers();
    setup({ 'PUT /api/recurring/gym/changes/2027-01-21': () => saving.promise });
    const { user } = renderApp(PATH);
    await user.click(await screen.findByRole('button', { name: 'Change Gym, due 21 Jan 2027' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Change Gym' }));
    fireEvent.change(sheet.getByLabelText('Date'), { target: { value: '2026-12-23' } });
    await user.click(sheet.getByRole('button', { name: 'Save for this payment' }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'January 2027' })).not.toBeInTheDocument();
    });
    expect(lists()[0]).toMatch(/23 Dec 2026Gym-£35\.00Just this once, usually 21 Jan 2027.*24 Dec 2026Gym/);
    saving.resolve({ ok: true });
  });

  it('dismisses an overdue one', async () => {
    setup();
    const { user } = renderApp(PATH);
    await user.click(await screen.findByRole('button', { name: /^Match or dismiss/ }));
    await user.click(await screen.findByRole('button', { name: 'Dismiss, it isn’t coming' }));
    await waitFor(() => {
      expect(screen.queryByText('Overdue')).not.toBeInTheDocument();
    });
    expect(lists()[0]).toBe('24 Dec 2026Gym-£35.00');
  });

  it('says when there’s nothing, or it can’t be read', async () => {
    setup({ [`GET ${LIST}`]: [] });
    const { unmount } = renderApp(PATH);
    expect(await screen.findByText('Nothing is scheduled between these dates.')).toBeInTheDocument();
    unmount();
    setup({ [`GET ${LIST}`]: { status: 500, body: { error: 'No list' } } });
    renderApp(PATH);
    expect(await screen.findByText('Couldn’t load what’s coming up')).toBeInTheDocument();
  });
});
