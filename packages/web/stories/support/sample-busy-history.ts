import { addMonths, type IsoDate, type Month, getMonthOf } from '@budget/core';
import type { Outcome, Step } from '#src/auto-budget/types.ts';
import type { HistoryEntry } from '#src/queries/useHistory.ts';
import { PERIOD } from './sample-budget.ts';
import { THIS_MONTH, TODAY, YESTERDAY } from './sample-money.ts';
import { AUTO_BUDGET_RUN } from './sample-runs.ts';

type ReasonOf<Kind> = Extract<Step['reason'], { kind: Kind }>;
type Rule = ReasonOf<'target'>['rule'];

const NEXT_MONTH = addMonths(THIS_MONTH, 1);
const HALF_A_YEAR = 6;
const NINE_MONTHS = 9;
const IN_SIX_MONTHS = addMonths(THIS_MONTH, HALF_A_YEAR);
const IN_NINE_MONTHS = addMonths(THIS_MONTH, NINE_MONTHS);

const buildRule = (fields: Partial<Rule>): Rule => ({
  kind: 'monthly',
  mode: 'add',
  amount: 30_000,
  dueDate: null,
  repeat: true,
  every: 1,
  unit: 'month',
  ...fields,
});

const step = ({ name, amount, month = THIS_MONTH }: { name: string; amount: number; month?: Month }, reason: Step['reason']): Step => ({
  month,
  categoryId: name,
  categoryName: name,
  amount,
  reason,
});

interface Paid {
  readonly name: string;
  readonly payee: string;
  readonly date: IsoDate;
  readonly cost: number;
  readonly amount?: number;
}

const buildPayment = ({ name, payee, date, cost, amount = cost }: Paid): Step =>
  step({ name, amount, month: getMonthOf(date) }, { kind: 'payment', name: payee, date, cost, had: 0 });

const buildTarget = ({ name, amount, rule: asked = buildRule({ amount }) }: { name: string; amount: number; rule?: Rule }): Step =>
  step({ name, amount }, { kind: 'target', rule: asked, goal: amount, had: 0 });

const YEARLY = { kind: 'yearly', unit: 'year' } as const;
const WEEKLY = buildRule({ kind: 'weekly', unit: 'week', amount: 6000, dueDate: `${THIS_MONTH}-05` });

const STEPS: Step[] = [
  step({ name: 'Phone', amount: -1450 }, { kind: 'overfunded', rule: buildRule({ amount: 1800 }), goal: 1800, had: 3250 }),
  step({ name: 'Parking', amount: -1200 }, { kind: 'overfunded', rule: null, goal: 0, had: 1200 }),
  step({ name: 'Going out', amount: 2375 }, { kind: 'overspend', overspent: 2375 }),
  buildPayment({ name: 'Rent', payee: 'Landlord', date: `${THIS_MONTH}-28`, cost: 95_000 }),
  buildPayment({ name: 'Gas and electricity', payee: 'Power Company', date: `${THIS_MONTH}-29`, cost: 8500 }),
  buildPayment({ name: 'Subscriptions', payee: 'Streaming Service', date: `${THIS_MONTH}-30`, cost: 1099 }),
  buildTarget({ name: 'Food', amount: 24_000, rule: WEEKLY }),
  buildTarget({ name: 'Going out', amount: 8000 }),
  buildTarget({ name: 'Holidays', amount: 10_000, rule: buildRule({ ...YEARLY, amount: 120_000, dueDate: `${IN_SIX_MONTHS}-01` }) }),
  buildTarget({ name: 'Car insurance', amount: 4200, rule: buildRule({ ...YEARLY, amount: 50_400, dueDate: `${IN_NINE_MONTHS}-14` }) }),
  buildPayment({ name: 'Council tax', payee: 'City Council', date: `${NEXT_MONTH}-05`, cost: 16_200 }),
  ...['05', '12', '19', '26'].map((day) => buildPayment({ name: 'Home', payee: 'Cleaner', date: `${NEXT_MONTH}-${day}`, cost: 2500 })),
  buildPayment({ name: 'Gym', payee: 'Gym', date: `${NEXT_MONTH}-08`, cost: 3500, amount: 2000 }),
];

const OUTCOME: Outcome = {
  available: 212_650,
  assigned: 181_374,
  left: 31_276,
  periods: [
    { start: PERIOD.from, end: PERIOD.to, month: THIS_MONTH },
    { start: `${NEXT_MONTH}-01`, end: `${NEXT_MONTH}-27`, month: NEXT_MONTH },
  ],
  steps: STEPS,
  pots: {
    moves: [
      { name: 'Bills', amount: 103_500, error: null },
      { name: 'Holidays', amount: 10_000, error: null },
      { name: 'Everyday', amount: -1450, error: null },
    ],
    error: null,
  },
};

const buildPot = (move: { id: string; at: string; name: string; amount: number; error?: string }): HistoryEntry => ({
  kind: 'pot',
  error: null,
  ...move,
});

const nothingLeft = {
  ...OUTCOME,
  assigned: 2375,
  left: 0,
  available: 2375,
  steps: STEPS.filter(({ reason }) => reason.kind === 'overspend'),
  pots: null,
};

export const BUSY_HISTORY: { entries: HistoryEntry[]; next: null } = {
  entries: [
    {
      id: 'm1',
      at: `${TODAY}T16:42:00Z`,
      kind: 'budget',
      month: THIS_MONTH,
      how: 'move',
      changes: [
        { name: 'Going out', amount: -1500 },
        { name: 'Food', amount: 1500 },
      ],
    },
    buildPot({ id: 'p1', at: `${TODAY}T15:10:00Z`, name: 'Everyday', amount: -1240 }),
    { id: 'busy', at: `${TODAY}T14:05:00Z`, kind: 'auto', run: { ...AUTO_BUDGET_RUN, id: 'busy', outcome: OUTCOME } },
    {
      id: 'manual',
      at: `${TODAY}T11:20:00Z`,
      kind: 'auto',
      run: { ...AUTO_BUDGET_RUN, id: 'manual', trigger: { kind: 'manual' }, outcome: nothingLeft },
    },
    { id: 'a1', at: `${TODAY}T09:12:00Z`, kind: 'budget', month: THIS_MONTH, how: 'assign', changes: [{ name: 'Holidays', amount: 5000 }] },
    buildPot({ id: 'p2', at: `${TODAY}T08:00:03Z`, name: 'Bills', amount: 8000 }),
    {
      id: 'reset',
      at: `${YESTERDAY}T18:05:00Z`,
      kind: 'budget',
      month: THIS_MONTH,
      how: 'reset available',
      changes: [
        { name: 'Going out', amount: -1500 },
        { name: 'Holidays', amount: -4000 },
      ],
    },
    buildPot({ id: 'p3', at: `${YESTERDAY}T12:30:00Z`, name: 'Bills', amount: 2500 }),
    buildPot({ id: 'p4', at: `${YESTERDAY}T09:00:00Z`, name: 'Holidays', amount: -5000, error: 'Monzo is having trouble.' }),
  ],
  next: null,
};
