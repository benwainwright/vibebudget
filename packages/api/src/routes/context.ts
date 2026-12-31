import { monthSchema, type IsoDate } from '@budget/core';
import type { Context } from 'hono';
import { z } from 'zod';
import type { Automation } from '#src/automation/automation.ts';
import type { BankJobs } from '#src/bank-jobs/bank-jobs.ts';
import type { BankService } from '#src/bank-service/bank-service.ts';
import type { AutoBudgeter } from '#src/auto-budget/auto-budgeter.ts';
import type { WithData } from '#src/data/with-data.ts';
import type { BankWatch } from '#src/bank-watch/bank-watch.ts';
import type { People, Person } from '#src/people.ts';
import type { PotSync } from '#src/pot-sync/pot-sync.ts';
import type { Repository } from '#src/repository/repository.ts';
import type { PushSender } from '#src/warnings/types.ts';
import type { Warnings } from '#src/warnings/warnings.ts';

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
  withData: WithData;
  readNow: () => Date;
  readToday: () => IsoDate;
  automation: Automation;
  pots: PotSync;
  autoBudgeter: AutoBudgeter;
  warnings: Warnings;
  jobs: BankJobs;
}

export const monthParameter = z.object({ month: monthSchema });
export const idParameter = z.object({ id: z.string().min(1) });

export function resolvePublicUrl(requestUrl: string, forwardedPrototype: string | undefined): string {
  const url = new URL(requestUrl);
  const prototype = forwardedPrototype?.split(',', 1)[0]?.trim();
  if (prototype === 'https' || prototype === 'http') {
    url.protocol = `${prototype}:`;
  }
  return url.href;
}

export const findAppAddress = (dependencies: AppDependencies, context: Context) =>
  dependencies.publicUrl ?? resolvePublicUrl(context.req.url, context.req.header('x-forwarded-proto'));

export function readBearer(header: string | undefined): string {
  return header?.startsWith('Bearer ') === true ? header.slice('Bearer '.length) : '';
}
