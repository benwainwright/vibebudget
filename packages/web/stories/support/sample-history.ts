import type { HistoryEntry } from '#src/queries/useHistory.ts';
import { THIS_MONTH, TODAY, YESTERDAY } from './sample-money.ts';
import { AUTO_BUDGET_RUN } from './sample-runs.ts';

export const HISTORY: { entries: HistoryEntry[]; next: null } = {
  entries: [
    { id: 'run', at: AUTO_BUDGET_RUN.startedAt, kind: 'auto', run: AUTO_BUDGET_RUN },
    {
      id: 'pot-in',
      at: `${TODAY}T08:00:03Z`,
      kind: 'pot',
      name: 'Bills',
      amount: 8000,
      error: null,
    },
    {
      id: 'moved',
      at: `${YESTERDAY}T18:20:00Z`,
      kind: 'budget',
      month: THIS_MONTH,
      how: 'move',
      changes: [
        { name: 'Going out', amount: -2000 },
        { name: 'Food', amount: 2000 },
      ],
    },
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
    {
      id: 'pot-out',
      at: `${YESTERDAY}T09:00:00Z`,
      kind: 'pot',
      name: 'Holidays',
      amount: -5000,
      error: 'Monzo is having trouble.',
    },
  ],
  next: null,
};
