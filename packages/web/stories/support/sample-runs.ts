import { required } from '@budget/core';
import type { InferResponseType } from 'hono/client';
import type { client } from '#src/api/client.ts';
import { PERIOD } from './sample-budget.ts';
import { NEXT_WEEK, THIS_MONTH, TODAY } from './sample-money.ts';

export const RUNS: InferResponseType<typeof client.budget.auto.runs.$get> = {
  running: false,
  unseen: 1,
  runs: [
    {
      id: 'run',
      trigger: {
        kind: 'income',
        via: 'webhook',
        income: [{ date: TODAY, payee: 'Employer', amount: 210_000 }],
      },
      status: 'done',
      startedAt: `${TODAY}T08:00:00Z`,
      finishedAt: `${TODAY}T08:00:02Z`,
      error: null,
      outcome: {
        available: 210_000,
        assigned: 103_500,
        left: 106_500,
        periods: [{ start: PERIOD.from, end: PERIOD.to, month: THIS_MONTH }],
        steps: [
          {
            month: THIS_MONTH,
            categoryId: 'rent',
            categoryName: 'Rent',
            amount: 95_000,
            reason: {
              kind: 'payment',
              name: 'Landlord',
              date: `${THIS_MONTH}-01`,
              cost: 95_000,
              had: 0,
            },
          },
          {
            month: THIS_MONTH,
            categoryId: 'power',
            categoryName: 'Gas and electricity',
            amount: 8500,
            reason: { kind: 'payment', name: 'Power Company', date: NEXT_WEEK, cost: 8500, had: 0 },
          },
        ],
        pots: { moves: [{ name: 'Bills', amount: 8000, error: null }], error: null },
      },
    },
  ],
};

export const AUTO_BUDGET_RUN = required(RUNS.runs[0]);
