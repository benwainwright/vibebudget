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

/** One person's budget, and the Monzo accounts linked to it. */
export interface Budget {
  repository: Repository;
  bank: BankService;
}

export interface AppDependencies {
  people: People;
  /** Opens someone's budget. The app keeps what it gives, until their Monzo client changes. */
  openBudget(person: Person): Promise<Budget>;
  /** Tells whether the quick sync has anything to do; null without Monzo. */
  watch: BankWatch | null;
  authSecret: string;
  cronSecret: string | undefined;
  /** The app's lasting public address, when it has one; otherwise the address each request came in at. */
  publicUrl?: string;
  now?: () => Date;
  /** Which deployment this is, in each ETag, so a new version, whose data may have a new shape, never answers "not modified" to an older one's. */
  buildId?: string;
  /** Sends push notifications; the Web Push protocol unless a test gives another. */
  sendPush?: PushSender;
}

/** What the routes work with: the budget of whoever's signed in, and the services built from it. */
export interface AppContext extends Budget {
  deps: AppDependencies;
  /** Whose budget it is, as they were when it was opened. */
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

/**
 * The address the app was reached at from outside. Behind a proxy such as
 * Vercel's, the request reaches the app over plain http, and the proxy says
 * in x-forwarded-proto that it really came in over https.
 */
export function publicUrl(requestUrl: string, forwardedProto: string | undefined): string {
  const url = new URL(requestUrl);
  const proto = forwardedProto?.split(',')[0]?.trim();
  if (proto === 'https' || proto === 'http') url.protocol = `${proto}:`;
  return url.toString();
}

/** Where the app can be reached from outside: its lasting address, or else the one this request came in at. */
export const appAddress = (deps: AppDependencies, c: Context) => deps.publicUrl ?? publicUrl(c.req.url, c.req.header('x-forwarded-proto'));

export function bearer(header: string | undefined): string {
  return header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
}
