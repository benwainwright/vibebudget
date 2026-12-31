import {
  computeBadgeCount,
  listLinesOf,
  onHand,
  getMessage,
  type NotificationCounts,
  type NotificationSettings,
  readProperty,
  getValue,
  findValueIfKnown,
  toIsoDate,
  getMonthOf,
  addMonths,
  computeBudget,
  payPeriod,
  listBillsAtRisk,
  computeForecast,
} from '@budget/core';
import { attempt } from '#src/attempt.ts';
import { readPriceRises } from '#src/automation/price-rises.ts';
import { readRecentRuns } from '#src/auto-budget/recent-runs.ts';
import type { Repository } from '#src/repository/repository.ts';
import { type PushSender, type PushSubscriptionRecord, type PushMessage, type WarningCard, WARNING_CARDS, type Warning } from './types.ts';
import { HttpStatus } from '#src/http-status.ts';
import { logEvent } from '#src/log.ts';
import { describeOverspentWarning, describeBills, describeForecast, describePrices, describeUncategorised } from './describe.ts';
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

const countWarnings = (warnings: Record<WarningCard, Warning>, autoBudget: number): NotificationCounts => ({
  overspent: warnings.overspent.keys.length,
  bills: warnings.bills.keys.length,
  forecast: Math.min(warnings.forecast.keys.length, 1),
  uncategorised: warnings.uncategorised.keys.length,
  prices: warnings.prices.keys.length,
  autoBudget,
});

const listOtherDevices = (saved: readonly PushSubscriptionRecord[] | null, endpoint: string): PushSubscriptionRecord[] =>
  (saved ?? []).filter((device) => device.endpoint !== endpoint);

export class Warnings {
  private readonly repository: Repository;
  private readonly now: () => Date;
  private readonly send: PushSender;

  public constructor({ repository, now, send }: WarningsParts) {
    this.repository = repository;
    this.now = now;
    this.send = send;
  }

  public async readCurrent(): Promise<Record<WarningCard, Warning>> {
    const today = toIsoDate(this.now());
    const month = getMonthOf(today);
    const [input, recurring, matches, accounts, recent, toCategorise] = await Promise.all([
      this.repository.budget.readBudgetInput(today),
      this.repository.schedules.listRecurring(),
      this.repository.schedules.listRecurringMatches(),
      this.repository.accounts.listAccounts(),
      this.repository.accounts.listBudgetChangesSince(`${addMonths(month, -1)}-01`),
      this.repository.transactions.toCategorise(month),
    ]);
    const rises = await readPriceRises({ repository: this.repository, recurring, matches, today });
    const budget = computeBudget({ input, month });

    const period = payPeriod(recurring, today);
    const later = computeBudget({ input, month: getMonthOf(period.to), current: month });
    const opening = onHand(accounts);
    const risen = recurring.flatMap(({ id, name }) => {
      const rise = rises.get(id);
      return rise ? { id, name, rise } : [];
    });
    return {
      overspent: describeOverspentWarning(listLinesOf(budget).filter((line) => line.available < 0)),
      bills: describeBills(listBillsAtRisk({ budget, recurring, matches, period, today, later })),
      forecast: describeForecast(computeForecast({ today, months: FORECAST_MONTHS, opening, recurring, matches, budget: input, recent })),
      uncategorised: describeUncategorised(toCategorise.map((item) => item.key)),
      prices: describePrices(risen),
    };
  }

  public async readCounts(): Promise<NotificationCounts> {
    const [warnings, { unseen }] = await Promise.all([this.readCurrent(), readRecentRuns(this.repository, this.now())]);
    return countWarnings(warnings, unseen);
  }

  public async listSubscriptions(): Promise<PushSubscriptionRecord[]> {
    return (await this.repository.settings.getSetting<PushSubscriptionRecord[]>(SUBSCRIPTIONS_KEY)) ?? [];
  }

  public async subscribe(subscription: PushSubscriptionRecord): Promise<void> {
    await this.repository.changeSetting<PushSubscriptionRecord[]>(SUBSCRIPTIONS_KEY, (saved) => [
      ...listOtherDevices(saved, subscription.endpoint),
      subscription,
    ]);
  }

  public async unsubscribe(endpoint: string): Promise<void> {
    await this.repository.changeSetting<PushSubscriptionRecord[]>(SUBSCRIPTIONS_KEY, (saved) => listOtherDevices(saved, endpoint));
  }

  public async notify(message: PushMessage, origin: string): Promise<void> {
    const [subscriptions, settings] = await Promise.all([this.listSubscriptions(), this.repository.settings.getNotificationSettings()]);
    if (subscriptions.length === 0 || !getValue(settings, message.card).notify) {
      return;
    }
    await this.sendAll({ subscriptions, message, badge: await this.countBadgeIfKnown(settings), origin });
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
      logEvent({ area: 'push', message: 'Couldn’t check the warnings', details: { error: getMessage(error) } });
      return [];
    }
  }

  private countBadgeIfKnown(settings: NotificationSettings): Promise<number | null> {
    return attempt(
      async () => computeBadgeCount(settings, await this.readCounts()),
      (error) => {
        logEvent({ area: 'push', message: 'Couldn’t count what needs a look', details: { error: getMessage(error) } });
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
        const status = readProperty(error, 'statusCode');
        if (status === HttpStatus.NotFound || status === HttpStatus.Gone) {
          await this.unsubscribe(subscription.endpoint);
        } else {
          kept.push(subscription);
          logEvent({
            area: 'push',
            message: 'Couldn’t send a notification',
            details: { card: message.card, error: getMessage(error) },
          });
        }
      }
    }
    return kept;
  }

  private async checkLocked({ origin, paymentsStillArriving }: Required<CheckInput>): Promise<WarningCard[]> {
    const [current, before, subscriptions, settings, { unseen }, pending] = await Promise.all([
      this.readCurrent(),
      this.repository.settings.getSetting<Partial<Record<WarningCard, string[]>>>(STATE_KEY),
      this.listSubscriptions(),
      this.repository.settings.getNotificationSettings(),
      readRecentRuns(this.repository, this.now()),
      this.repository.pending.listPending(),
    ]);
    const warnings = paymentsStillArriving
      ? withoutNewPending({ warnings: current, alreadyKnown: before?.uncategorised ?? [], pending })
      : current;
    await this.repository.settings.setSetting(
      STATE_KEY,
      Object.fromEntries(WARNING_CARDS.map((card) => [card, getValue(warnings, card).keys])),
    );
    if (before === null) {
      return [];
    }
    const turned = WARNING_CARDS.filter(
      (card) =>
        getValue(settings, card).notify &&
        getValue(warnings, card).keys.some((key) => !(findValueIfKnown(before, card) ?? []).includes(key)),
    );
    const badge = computeBadgeCount(settings, countWarnings(warnings, unseen));
    await this.sendTurned({ subscriptions, messages: turned.map((card) => ({ ...getValue(warnings, card), card })), badge, origin });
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
