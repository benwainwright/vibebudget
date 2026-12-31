import {
  badgeCount,
  linesOf,
  onHand,
  messageOf,
  type NotificationCounts,
  type NotificationSettings,
  propertyOf,
  valueFor,
  valueIfKnown,
  toIsoDate,
  monthOf,
  addMonths,
  computeBudget,
  payPeriod,
  billsAtRisk,
  forecast,
} from '@budget/core';
import { attempt } from '#src/attempt.ts';
import { recentRuns } from '#src/auto-budget/recent-runs.ts';
import type { Repository } from '#src/repository/repository.ts';
import { type PushSender, type PushSubscriptionRecord, type PushMessage, type WarningCard, WARNING_CARDS, type Warning } from './types.ts';
import { HttpStatus } from '#src/http-status.ts';
import { logEvent } from '#src/log.ts';
import { overspentWarning, billsWarning, forecastWarning, uncategorisedWarning } from './describe.ts';
import { withLock } from '#src/lock.ts';
import { withoutNewPending } from './still-arriving.ts';

export const FORECAST_MONTHS = 12;

const SUBSCRIPTIONS_KEY = 'pushSubscriptions';

const STATE_KEY = 'warningState';

const LOCK_KEY = 'warningLock';

const WARNING_LOCK = { holdMs: 60_000, waitMs: 30_000, pollMs: 250 };

interface WarningsParts {
  repository: Repository;
  now: () => Date;
  send: PushSender;
}

interface SendAllInput {
  subscriptions: PushSubscriptionRecord[];
  message: PushMessage;
  badge: number | null;
  origin: string;
}

interface SendTurnedInput extends Omit<SendAllInput, 'message'> {
  messages: Omit<PushMessage, 'url'>[];
}

interface CheckInput {
  origin: string;
  paymentsStillArriving?: boolean;
}

const countsOf = (warnings: Record<WarningCard, Warning>, autoBudget: number): NotificationCounts => ({
  overspent: warnings.overspent.keys.length,
  bills: warnings.bills.keys.length,
  forecast: Math.min(warnings.forecast.keys.length, 1),
  uncategorised: warnings.uncategorised.keys.length,
  autoBudget,
});

export class Warnings {
  private readonly repository: Repository;
  private readonly now: () => Date;
  private readonly send: PushSender;

  public constructor({ repository, now, send }: WarningsParts) {
    this.repository = repository;
    this.now = now;
    this.send = send;
  }

  public async current(): Promise<Record<WarningCard, Warning>> {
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

    const period = payPeriod(recurring, today);
    const later = computeBudget({ input, month: monthOf(period.to), current: month });
    const opening = onHand(accounts);
    return {
      overspent: overspentWarning(linesOf(budget).filter((line) => line.available < 0)),
      bills: billsWarning(billsAtRisk({ budget, recurring, matches, period, today, later })),
      forecast: forecastWarning(forecast({ today, months: FORECAST_MONTHS, opening, recurring, matches, budget: input, recent })),
      uncategorised: uncategorisedWarning(toCategorise.map((item) => item.key)),
    };
  }

  public async counts(): Promise<NotificationCounts> {
    const [warnings, { unseen }] = await Promise.all([this.current(), recentRuns(this.repository, this.now())]);
    return countsOf(warnings, unseen);
  }

  public async subscriptions(): Promise<PushSubscriptionRecord[]> {
    return (await this.repository.settings.getSetting<PushSubscriptionRecord[]>(SUBSCRIPTIONS_KEY)) ?? [];
  }

  public async subscribe(subscription: PushSubscriptionRecord): Promise<void> {
    const subscriptionsResult = await this.subscriptions();
    const others = subscriptionsResult.filter((saved) => saved.endpoint !== subscription.endpoint);
    await this.repository.settings.setSetting(SUBSCRIPTIONS_KEY, [...others, subscription]);
  }

  public async unsubscribe(endpoint: string): Promise<void> {
    const subscriptionsResult = await this.subscriptions();
    await this.repository.settings.setSetting(
      SUBSCRIPTIONS_KEY,
      subscriptionsResult.filter((saved) => saved.endpoint !== endpoint),
    );
  }

  public async notify(message: PushMessage, origin: string): Promise<void> {
    const [subscriptions, settings] = await Promise.all([this.subscriptions(), this.repository.settings.notificationSettings()]);
    if (subscriptions.length === 0 || !valueFor(settings, message.card).notify) {
      return;
    }
    await this.sendAll({ subscriptions, message, badge: await this.badgeIfKnown(settings), origin });
  }

  public async check({ origin, paymentsStillArriving = false }: CheckInput): Promise<WarningCard[]> {
    try {
      return await withLock({
        repository: this.repository,
        key: LOCK_KEY,
        times: WARNING_LOCK,
        now: this.now,
        work: () => this.checkLocked({ origin, paymentsStillArriving }),
        busy: () => [],
      });
    } catch (error) {
      logEvent({ area: 'push', message: 'Couldn’t check the warnings', details: { error: messageOf(error) } });
      return [];
    }
  }

  private badgeIfKnown(settings: NotificationSettings): Promise<number | null> {
    return attempt(
      async () => badgeCount(settings, await this.counts()),
      (error) => {
        logEvent({ area: 'push', message: 'Couldn’t count what needs a look', details: { error: messageOf(error) } });
        return null;
      },
    );
  }

  private async sendAll({ subscriptions, message, badge, origin }: SendAllInput): Promise<PushSubscriptionRecord[]> {
    const payload = JSON.stringify({ ...message, badge });
    const kept: PushSubscriptionRecord[] = [];
    for (const subscription of subscriptions) {
      try {
        await this.send({ subscription, payload, origin });
        kept.push(subscription);
      } catch (error) {
        const status = propertyOf(error, 'statusCode');
        if (status === HttpStatus.NotFound || status === HttpStatus.Gone) {
          await this.unsubscribe(subscription.endpoint);
        } else {
          kept.push(subscription);
          logEvent({
            area: 'push',
            message: 'Couldn’t send a notification',
            details: { card: message.card, error: messageOf(error) },
          });
        }
      }
    }
    return kept;
  }

  private async checkLocked({ origin, paymentsStillArriving }: Required<CheckInput>): Promise<WarningCard[]> {
    const [current, before, subscriptions, settings, { unseen }, pending] = await Promise.all([
      this.current(),
      this.repository.settings.getSetting<Partial<Record<WarningCard, string[]>>>(STATE_KEY),
      this.subscriptions(),
      this.repository.settings.notificationSettings(),
      recentRuns(this.repository, this.now()),
      this.repository.pending.listPending(),
    ]);
    const warnings = paymentsStillArriving
      ? withoutNewPending({ warnings: current, alreadyKnown: before?.uncategorised ?? [], pending })
      : current;
    await this.repository.settings.setSetting(
      STATE_KEY,
      Object.fromEntries(WARNING_CARDS.map((card) => [card, valueFor(warnings, card).keys])),
    );
    if (before === null) {
      return [];
    }
    const turned = WARNING_CARDS.filter(
      (card) =>
        valueFor(settings, card).notify && valueFor(warnings, card).keys.some((key) => !(valueIfKnown(before, card) ?? []).includes(key)),
    );
    const badge = badgeCount(settings, countsOf(warnings, unseen));
    await this.sendTurned({ subscriptions, messages: turned.map((card) => ({ ...valueFor(warnings, card), card })), badge, origin });
    return turned;
  }

  private async sendTurned({ subscriptions, messages, badge, origin }: SendTurnedInput): Promise<void> {
    let devices = subscriptions;
    for (const { card, title, body } of messages) {
      devices = await this.sendAll({ subscriptions: devices, message: { card, title, body, url: '/' }, badge, origin });
      logEvent({ area: 'push', message: 'Warning turned red', details: { card, devices: subscriptions.length } });
    }
  }
}
