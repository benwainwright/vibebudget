import type { AutoBudgetRunRecord } from './useAutoBudgetRuns.ts';

export type Outcome = NonNullable<AutoBudgetRunRecord['outcome']>;

export type Step = Outcome['steps'][number];

export type Kind = Step['reason']['kind'];
