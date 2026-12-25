import { monthSchema, type IsoDate } from '@budget/core';
import type { Context } from 'hono';
import { z } from 'zod';
import type { Automation } from '../automation/index.ts';
import type { BankJobs } from '../bank-jobs/index.ts';
import type { BankService } from '../bank-service/index.ts';
import type { AutoBudgeter } from '../auto-budget/index.ts';
import type { BankWatch } from '../bank-watch/index.ts';
import type { People, Person } from '../people.ts';
import type { PotSync } from '../pot-sync/index.ts';
import type { Repository } from '../repository/index.ts';
import type { PushSender, Warnings } from '../warnings/index.ts';

export interface Budget {
  repository: Repository;
  bank: BankService;
}

export interface AppDependencies {
  people: People;
  openBudget(person: Person): Promise<Budget>;
  watch: BankWatch | null;
  authSecret: string;
  cronSecret: string | undefined;
  publicUrl?: string | undefined;
  now?: () => Date;
  buildId?: string | undefined;
  sendPush?: PushSender;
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
  if (prototype === 'https' || prototype === 'http') url.protocol = `${prototype}:`;
  return url.href;
}

export const appAddress = (dependencies: AppDependencies, context: Context) =>
  dependencies.publicUrl ?? publicUrl(context.req.url, context.req.header('x-forwarded-proto'));

export function bearer(header: string | undefined): string {
  return header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
}
