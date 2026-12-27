import { EMPTY_OVERLAY, type Scenario } from '@budget/core';
import type { InferResponseType } from 'hono/client';
import type { client } from '#src/api/client.ts';
import { BUDGET, NEXT_WEEK, SCHEDULES, TODAY } from './sample-money.ts';

export const SCENARIO: Scenario = {
  id: 'new-car',
  name: 'Buy a car',
  overlay: {
    ...EMPTY_OVERLAY,
    payments: [
      {
        id: 'car',
        name: 'Car loan',
        amount: -22_000,
        frequency: 'monthly',
        date: NEXT_WEEK,
        until: null,
        categoryId: 'fun',
        isSalary: false,
        fromTarget: false,
        recurringId: null,
      },
    ],
  },
};

const SCENARIO_BASE: InferResponseType<typeof client.scenarios.base.$get> = {
  today: TODAY,
  budget: BUDGET,
  recurring: SCHEDULES,
};

export const WITH_SCENARIO = {
  'GET /api/scenarios': [SCENARIO],
  'GET /api/scenarios/base': SCENARIO_BASE,
};
