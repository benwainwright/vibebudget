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
} from '@budget/core';
import { createECDH, createHash } from 'node:crypto';
import { sendNotification } from 'web-push';
import { withLock } from '../lock.ts';
import { logEvent } from '../log.ts';
import type { Repository } from '../repository/index.ts';

/** The home page's warning cards that can tell you when they turn red. */
export const WARNING_CARDS = ['overspent', 'bills', 'forecast', 'uncategorised'] as const;
export type WarningCard = (typeof WARNING_CARDS)[number];

/** How far ahead the forecast warning looks, as the home page does. */
export const FORECAST_MONTHS = 12;

export interface Warning {
  /** What's wrong, one key each (a category id, or the day money runs out). */
  keys: string[];
  title: string;
  body: string;
}

/** A browser's push subscription, as PushSubscription.toJSON() gives it. */
export interface PushSubscriptionRecord {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** What a push notification says, and the page it opens. */
export interface PushMessage {
  card: string;
  title: string;
  body: string;
  url: string;
}

/** Sends one push message; rejects with a statusCode of 404 or 410 when the subscription has gone. */
export type PushSender = (subscription: PushSubscriptionRecord, payload: string, origin: string) => Promise<void>;

const SUBSCRIPTIONS_KEY = 'pushSubscriptions';
const STATE_KEY = 'warningState';
const LOCK_KEY = 'warningLock';
const WARNING_LOCK = { holdMs: 60_000, waitMs: 30_000, pollMs: 250 };

/**
 * The app's VAPID keys, which push services use to know messages come from
 * it. They're made from AUTH_SECRET, so there's nothing more to set up, and
 * they stay the same from one start to the next.
 */
export function vapidKeys(authSecret: string): { publicKey: string; privateKey: string } {
  const privateKey = createHash('sha256').update(`vapid:${authSecret}`).digest();
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(privateKey);
  return { publicKey: ecdh.getPublicKey().toString('base64url'), privateKey: privateKey.toString('base64url') };
}

/** Sends with the Web Push protocol, signed with the app's VAPID keys. */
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
const count = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;
const day = (date: IsoDate) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/**
 * Watches the home page's warnings, and sends a push notification for a card
 * when something new turns it red: a category newly overspent, a bill newly
 * at risk, money newly running out, or a transaction no rule could categorise.
 * Run after a sync in the background.
 */
export class Warnings {
  constructor(
    private readonly repository: Repository,
    private readonly now: () => Date,
    private readonly send: PushSender,
  ) {}

  /** What each warning card says now; a card with no keys is green. */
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
    const budget = computeBudget(input, month);

    const over = budget.groups.flatMap((group) => group.categories).filter((line) => line.available < 0);
    const period = payPeriod(recurring, today);
    const risks = billsAtRisk(budget, recurring, matches, period, today, computeBudget(input, monthOf(period.to), month));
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

    // Bills needing what's set aside for longer targets comes first when it isn't the same day the money runs out.
    const dips = firstShortDay !== null && firstShortDay !== firstEmptyDay;
    const dipping = dips ? `You’d be using money set aside for longer targets from ${day(firstShortDay)}. ` : '';

    return {
      overspent: {
        keys: over.map((line) => line.id),
        title: over.length === 1 ? `${String(over[0]?.name)} is overspent` : `${String(over.length)} categories are overspent`,
        body: `${list(over.map((line) => `${line.name} by ${formatMoney(-line.available)}`))}. Tap to cover it.`,
      },
      bills: {
        keys: risks.map((risk) => risk.categoryId),
        title: risks.length === 1 ? `A bill might bounce` : `${String(risks.length)} bills might bounce`,
        body: `${list(risks.map((risk) => `${risk.name} is ${formatMoney(risk.short)} short`))}. Tap to fund it.`,
      },
      forecast: {
        // Told apart, so either is news after the other.
        keys: [...(dips ? [`set-aside:${firstShortDay}`] : []), ...(firstEmptyDay ? [firstEmptyDay] : [])],
        title: firstEmptyDay ? 'Money is forecast to run out' : 'Bills are forecast to need money you set aside',
        body: `${dipping}${firstEmptyDay ? `Your money drops below zero on ${day(firstEmptyDay)}. ` : ''}Tap to see the forecast.`,
      },
      uncategorised: {
        keys: toCategorise.map((item) => item.key),
        title: `${count(toCategorise.length, 'transaction needs', 'transactions need')} a category`,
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

  /** Sends a notification to every subscribed device. A device that can't be reached doesn't stop the rest. */
  async notify(message: PushMessage, origin: string): Promise<void> {
    await this.sendAll(await this.subscriptions(), message, origin);
  }

  /**
   * Sends to each device, and stops sending to one whose browser dropped it,
   * or that the app was removed from. Returns the devices still subscribed.
   */
  private async sendAll(subscriptions: PushSubscriptionRecord[], message: PushMessage, origin: string): Promise<PushSubscriptionRecord[]> {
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
          logEvent('push', 'Couldn’t send a notification', { card: message.card, error: (error as Error).message });
        }
      }
    }
    return kept;
  }

  /**
   * Compares the warnings with last time, and for each card with something
   * new wrong, notifies every subscribed device. Returns the cards sent.
   * Never throws, so a sync is never undone by it.
   *
   * One at a time: Monzo sends several webhooks for one payment, and checks
   * that ran together would each find the same news and send it again.
   */
  async check(origin: string): Promise<WarningCard[]> {
    try {
      return await withLock(
        this.repository,
        LOCK_KEY,
        WARNING_LOCK,
        this.now,
        () => this.checkLocked(origin),
        () => [],
      );
    } catch (error) {
      logEvent('push', 'Couldn’t check the warnings', { error: (error as Error).message });
      return [];
    }
  }

  private async checkLocked(origin: string): Promise<WarningCard[]> {
    const [warnings, before, subscriptions] = await Promise.all([
      this.current(),
      this.repository.settings.getSetting<Partial<Record<WarningCard, string[]>>>(STATE_KEY),
      this.subscriptions(),
    ]);
    await this.repository.settings.setSetting(STATE_KEY, Object.fromEntries(WARNING_CARDS.map((card) => [card, warnings[card].keys])));
    // The first check only notes where things stand.
    if (before === null) return [];
    const turned = WARNING_CARDS.filter((card) => warnings[card].keys.some((key) => !(before[card] ?? []).includes(key)));
    let devices = subscriptions;
    for (const card of turned) {
      const { title, body } = warnings[card];
      // Each opens the home page, where the card says what to do.
      devices = await this.sendAll(devices, { card, title, body, url: '/' }, origin);
      logEvent('push', 'Warning turned red', { card, devices: subscriptions.length });
    }
    return turned;
  }
}
