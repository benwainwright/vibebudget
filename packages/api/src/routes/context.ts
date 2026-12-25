import { monthSchema, type IsoDate } from '@budget/core';
import type { Context } from 'hono';
import { z } from 'zod';
import type { Automation } from '../automation/automation.ts';
import type { BankJobs } from '../bank-jobs/bank-jobs.ts';
import type { BankService } from '../bank-service/bank-service.ts';
import type { AutoBudgeter } from '../auto-budget/auto-budgeter.ts';
import type { BankWatch } from '../bank-watch/bank-watch.ts';
import type { People, Person } from '../people.ts';
import type { PotSync } from '../pot-sync/pot-sync.ts';
import type { Repository } from '../repository/repository.ts';
import type { PushSender } from '../warnings/types.ts';
import type { Warnings } from '../warnings/warnings.ts';

export interface Budget {
  repository: Repository;
  bank: BankService;
}

export interface AppDependencies {
  people: People;
  watch: BankWatch | null;
  authSecret: string;
  cronSecret: string | undefined;
  publicUrl?: string | undefined;
  now?: () => Date;
  buildId?: string | undefined;
  sendPush?: PushSender;
  openBudget(person: Person): Promise<Budget>;
}

export interface AppContext extends Budget {
  deps: AppDependencies;
  person: Person;
  now: () => Date;
  today: () => IsoDate;
  automation: Automation;
  pots: PotSync;
  autoBudgeter: AutoBudgeter;
  warnings: Warnings;
  jobs: BankJobs;
}

export const monthParameter = z.object({ month: monthSchema });
export const idParameter = z.object({ id: z.string().min(1) });

export function publicUrl(requestUrl: string, forwardedPrototype: string | undefined): string {
  const url = new URL(requestUrl);
  const prototype = forwardedPrototype?.split(',', 1)[0]?.trim();
  if (prototype === 'https' || prototype === 'http') {
    url.protocol = `${prototype}:`;
  }
  return url.href;
}

export const appAddress = (dependencies: AppDependencies, context: Context) =>
  dependencies.publicUrl ?? publicUrl(context.req.url, context.req.header('x-forwarded-proto'));

export function bearer(header: string | undefined): string {
  return header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
}
