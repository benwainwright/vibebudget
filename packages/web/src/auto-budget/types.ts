import type { IsoDate } from '@budget/core';
import type { AutoBudgetRunRecord } from './useAutoBudgetRuns.ts';

export type Outcome = NonNullable<AutoBudgetRunRecord['outcome']>;

export type Step = Outcome['steps'][number];

export type Kind = Step['reason']['kind'];

export type JoinedStep = Step & { readonly dates?: readonly IsoDate[] };
