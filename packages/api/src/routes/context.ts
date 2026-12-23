import { monthSchema } from '@budget/core';
import type { Context } from 'hono';
import { z } from 'zod';
import { Automation } from '../automation.ts';
import type { BankService } from '../bank-service.ts';
import { AutoBudgeter } from '../auto-budget.ts';
import type { BankWatch } from '../bank-watch.ts';
import { PotSync } from '../pot-sync.ts';
import type { Repository } from '../repository/index.ts';
import { Warnings, type PushSender } from '../warnings.ts';

export interface AppDependencies {
  repository: Repository;
  bank: BankService;
  /** Tells whether the quick sync has anything to do; null without Monzo. */
  watch: BankWatch | null;
  appPassword: string;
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

/** What the routes work with: the app's dependencies, and the services built from them. */
export interface AppContext {
  deps: AppDependencies;
  repository: Repository;
  bank: BankService;
  now: () => Date;
  automation: Automation;
  pots: PotSync;
  autoBudgeter: AutoBudgeter;
  warnings: Warnings;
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
