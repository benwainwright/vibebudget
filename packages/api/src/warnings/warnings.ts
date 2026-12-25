import { HttpStatus } from '../http-status.ts';
import {
  addMonths,
  billsAtRisk,
  computeBudget,
  forecast,
  formatMoney,
  monthOf,
  payPeriod,
  SECONDS_PER_DAY,
  toIsoDate,
  type IsoDate,
  valueFor,
  valueIfKnown,
} from '@budget/core';
import { createECDH, createHash } from 'node:crypto';
import { sendNotification } from 'web-push';
import { withLock } from '../lock.ts';
import { logEvent } from '../log.ts';
import type { Repository } from '../repository/index.ts';

export const WARNING_CARDS = ['overspent', 'bills', 'forecast', 'uncategorised'] as const;
export type WarningCard = (typeof WARNING_CARDS)[number];

export const FORECAST_MONTHS = 12;

export interface Warning {
  keys: string[];
  title: string;
  body: string;
}

export interface PushSubscriptionRecord {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface PushMessage {
  card: string;
  title: string;
  body: string;
  url: string;
}

export type PushSender = (subscription: PushSubscriptionRecord, payload: string, origin: string) => Promise<void>;

const SUBSCRIPTIONS_KEY = 'pushSubscriptions';
const STATE_KEY = 'warningState';
const LOCK_KEY = 'warningLock';
const WARNING_LOCK = { holdMs: 60_000, waitMs: 30_000, pollMs: 250 };

export function vapidKeys(authSecret: string): { publicKey: string; privateKey: string } {
  const privateKey = createHash('sha256').update(`vapid:${authSecret}`).digest();
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(privateKey);
  return { publicKey: ecdh.getPublicKey().toString('base64url'), privateKey: privateKey.toString('base64url') };
}

export function webPushSender(authSecret: string): PushSender {
  const { publicKey, privateKey } = vapidKeys(authSecret);
  return async (subscription, payload, origin) => {
    await sendNotification(subscription, payload, {
      vapidDetails: { subject: origin.startsWith('https:') ? origin : 'mailto:budget@example.com', publicKey, privateKey },
      TTL: SECONDS_PER_DAY,
    });
  };
}

const list = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${String(names.at(-1))}`);
const count = ({ amount, one, many }: { amount: number; one: string; many: string }) => `${String(amount)} ${amount === 1 ? one : many}`;
const day = (date: IsoDate) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

interface WarningsParts {
  repository: Repository;
  now: () => Date;
  send: PushSender;
}

interface SendAllInput {
  subscriptions: PushSubscriptionRecord[];
  message: PushMessage;
  origin: string;
}

export class Warnings {
  private readonly repository: Repository;
  private readonly now: () => Date;
  private readonly send: PushSender;

  constructor({ repository, now, send }: WarningsParts) {
    this.repository = repository;
    this.now = now;
    this.send = send;
  }

  private async sendAll({ subscriptions, message, origin }: SendAllInput): Promise<PushSubscriptionRecord[]> {
    const payload = JSON.stringify(message);
    const kept: PushSubscriptionRecord[] = [];
    for (const subscription of subscriptions) {
      try {
        await this.send(subscription, payload, origin);
        kept.push(subscription);
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === HttpStatus.NotFound || status === HttpStatus.Gone) await this.unsubscribe(subscription.endpoint);
        else {
          kept.push(subscription);
          logEvent({
            area: 'push',
            message: 'Couldn’t send a notification',
            details: { card: message.card, error: (error as Error).message },
          });
        }
      }
    }
    return kept;
  }

  private async checkLocked(origin: string): Promise<WarningCard[]> {
    const [warnings, before, subscriptions] = await Promise.all([
      this.current(),
      this.repository.settings.getSetting<Partial<Record<WarningCard, string[]>>>(STATE_KEY),
      this.subscriptions(),
    ]);
    await this.repository.settings.setSetting(
      STATE_KEY,
      Object.fromEntries(WARNING_CARDS.map((card) => [card, valueFor(warnings, card).keys])),
    );
    if (before === null) return [];
    const turned = WARNING_CARDS.filter((card) =>
      valueFor(warnings, card).keys.some((key) => !(valueIfKnown(before, card) ?? []).includes(key)),
    );
    let devices = subscriptions;
    for (const card of turned) {
      const { title, body } = valueFor(warnings, card);
      devices = await this.sendAll({ subscriptions: devices, message: { card, title, body, url: '/' }, origin });
      logEvent({ area: 'push', message: 'Warning turned red', details: { card, devices: subscriptions.length } });
    }
    return turned;
  }

  async current(): Promise<Record<WarningCard, Warning>> {
    const today = toIsoDate(this.now());
    const month = monthOf(today);
    const [input, recurring, matches, accounts, recent, toCategorise] = await Promise.all([
      this.repository.budget.budgetInput(today),
      this.repository.schedules.listRecurring(),
      this.repository.schedules.recurringMatches(),
      this.repository.accounts.listAccounts(),
      this.repository.accounts.budgetChangesSince(`${addMonths(month, -1)}-01`),
      this.repository.transactions.toCategorise(month),
    ]);
    const budget = computeBudget({ input, month });

    const over = budget.groups.flatMap((group) => group.categories).filter((line) => line.available < 0);
    const period = payPeriod(recurring, today);
    const risks = billsAtRisk({
      budget,
      recurring,
      matches,
      period,
      today,
      later: computeBudget({ input, month: monthOf(period.to), current: month }),
    });
    const opening = accounts.filter((account) => account.onBudget && !account.closed).reduce((sum, account) => sum + account.balance, 0);
    const { firstShortDay, firstEmptyDay } = forecast({
      today,
      months: FORECAST_MONTHS,
      opening,
      recurring,
      matches,
      budget: input,
      recent,
    });

    const isDips = firstShortDay !== null && firstShortDay !== firstEmptyDay;
    const dipping = isDips ? `You’d be using money set aside for longer targets from ${day(firstShortDay)}. ` : '';

    return {
      overspent: {
        keys: over.map((line) => line.id),
        title: over.length === 1 ? `${String(over[0]?.name)} is overspent` : `${String(over.length)} categories are overspent`,
        body: `${list(over.map((line) => `${line.name} by ${formatMoney({ amount: -line.available })}`))}. Tap to cover it.`,
      },
      bills: {
        keys: risks.map((risk) => risk.categoryId),
        title: risks.length === 1 ? `A bill might bounce` : `${String(risks.length)} bills might bounce`,
        body: `${list(risks.map((risk) => `${risk.name} is ${formatMoney({ amount: risk.short })} short`))}. Tap to fund it.`,
      },
      forecast: {
        keys: [...(isDips ? [`set-aside:${firstShortDay}`] : []), ...(firstEmptyDay ? [firstEmptyDay] : [])],
        title: firstEmptyDay ? 'Money is forecast to run out' : 'Bills are forecast to need money you set aside',
        body: `${dipping}${firstEmptyDay ? `Your money drops below zero on ${day(firstEmptyDay)}. ` : ''}Tap to see the forecast.`,
      },
      uncategorised: {
        keys: toCategorise.map((item) => item.key),
        title: `${count({ amount: toCategorise.length, one: 'transaction needs', many: 'transactions need' })} a category`,
        body: 'No rule matched them. Tap to categorise them.',
      },
    };
  }

  async subscriptions(): Promise<PushSubscriptionRecord[]> {
    return (await this.repository.settings.getSetting<PushSubscriptionRecord[]>(SUBSCRIPTIONS_KEY)) ?? [];
  }

  async subscribe(subscription: PushSubscriptionRecord): Promise<void> {
    const others = (await this.subscriptions()).filter((saved) => saved.endpoint !== subscription.endpoint);
    await this.repository.settings.setSetting(SUBSCRIPTIONS_KEY, [...others, subscription]);
  }

  async unsubscribe(endpoint: string): Promise<void> {
    await this.repository.settings.setSetting(
      SUBSCRIPTIONS_KEY,
      (await this.subscriptions()).filter((saved) => saved.endpoint !== endpoint),
    );
  }

  async notify(message: PushMessage, origin: string): Promise<void> {
    await this.sendAll({ subscriptions: await this.subscriptions(), message, origin });
  }

  async check(origin: string): Promise<WarningCard[]> {
    try {
      return await withLock({
        repository: this.repository,
        key: LOCK_KEY,
        times: WARNING_LOCK,
        now: this.now,
        work: () => this.checkLocked(origin),
        busy: () => [],
      });
    } catch (error) {
      logEvent({ area: 'push', message: 'Couldn’t check the warnings', details: { error: (error as Error).message } });
      return [];
    }
  }
}
