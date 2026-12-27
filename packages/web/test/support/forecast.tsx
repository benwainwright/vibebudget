import { vi } from 'vitest';

export const day = ({
  date,
  balance,
  setAside = 0,
}: {
  date: string;
  balance: number;
  setAside?: number;
}) => ({ date, balance, setAside });

export const event = (fields: Record<string, unknown>) => ({
  kind: 'scheduled',
  recurringId: 'r',
  categoryId: null,
  late: false,
  target: null,
  funded: null,
  alreadySpent: 0,
  catchUp: 0,
  madeUp: null,
  fromSetAside: 0,
  setAside: 0,
  age: null,
  short: 0,
  ...fields,
});

export const trend = ({
  perMonth,
  from = '2027-01',
  to = '2027-12',
}: {
  perMonth: number;
  from?: string;
  to?: string;
}) => ({
  from,
  to,
  start: 100_000,
  end: 100_000 + perMonth * 11,
  perMonth,
});

export const short = {
  from: '2026-12-30',
  to: '2027-01-31',
  opening: 5000,
  setAside: 0,
  days: [
    day({ date: '2026-12-30', balance: 2000 }),
    day({ date: '2026-12-31', balance: 1000 }),
    day({ date: '2027-01-01', balance: -9000 }),
    day({ date: '2027-01-02', balance: 290_000 }),
    day({ date: '2027-02-01', balance: 290_000 }),
  ],
  events: [
    event({ date: '2026-12-30', name: 'Gym', amount: -3000, late: true, balance: 2000 }),
    event({
      date: '2027-01-01',
      name: 'Rent',
      amount: -10_000,
      balance: -9000,
      age: 20,
      short: 9000,
    }),
    event({
      date: '2027-01-01',
      name: 'Car',
      amount: -500,
      kind: 'target',
      recurringId: null,
      target: -2000,
      funded: 500,
      balance: -9500,
      age: 1,
    }),
    event({
      date: '2027-01-01',
      name: 'Food',
      amount: -100,
      kind: 'target',
      recurringId: null,
      target: -100,
      funded: 100,
      balance: -9600,
    }),
    event({ date: '2027-01-02', name: 'Pay', amount: 300_000, balance: 290_000 }),
  ],
  months: [
    {
      month: '2026-12',
      opening: 5000,
      income: 0,
      bills: -3000,
      unfunded: 0,
      closing: 1000,
      setAside: 0,
      lowest: day({ date: '2026-12-31', balance: 1000 }),
      growth: 400,
    },
    {
      month: '2027-01',
      opening: 1000,
      income: 300_000,
      bills: -10_500,
      unfunded: 1500,
      closing: 290_000,
      setAside: 0,
      lowest: day({ date: '2027-01-01', balance: -9500 }),
      growth: -10_500,
    },
  ],
  lowest: day({ date: '2027-01-01', balance: -9500 }),
  firstShortDay: '2027-01-01',
  firstEmptyDay: '2027-01-01',
  trend: null,
  funding: {
    to: '2027-12-31',
    balances: false,
    gaps: [{ date: '2027-01-01', name: 'Rent', kind: 'scheduled', short: 9000 }],
    trend: trend({ perMonth: 500 }),
  },
  shortPayments: [event({ date: '2027-01-01', name: 'Rent', amount: -10_000, balance: -9000 })],
};

export const onPhone = () => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
};

export const target = ({
  name,
  funded,
  alreadySpent,
}: {
  name: string;
  funded: number;
  alreadySpent: number;
}) =>
  event({
    date: '2026-12-30',
    name,
    amount: -funded,
    kind: 'target',
    recurringId: null,
    target: -4000,
    funded,
    alreadySpent,
    balance: 1000,
  });
