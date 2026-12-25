import { monthSchema } from '@budget/core';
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
  publicUrl?: string;
  now?: () => Date;
  buildId?: string;
  sendPush?: PushSender;
}

export interface AppContext extends Budget {
  deps: AppDependencies;
  person: Person;
  now: () => Date;
  automation: Automation;
  pots: PotSync;
  autoBudgeter: AutoBudgeter;
  warnings: Warnings;
  jobs: BankJobs;
}

export const monthParam = z.object({ month: monthSchema });
export const idParam = z.object({ id: z.string().min(1) });

export function publicUrl(requestUrl: string, forwardedProto: string | undefined): string {
  const url = new URL(requestUrl);
  const proto = forwardedProto?.split(',')[0]?.trim();
  if (proto === 'https' || proto === 'http') url.protocol = `${proto}:`;
  return url.toString();
}

export const appAddress = (deps: AppDependencies, c: Context) => deps.publicUrl ?? publicUrl(c.req.url, c.req.header('x-forwarded-proto'));

export function bearer(header: string | undefined): string {
  return header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
}
