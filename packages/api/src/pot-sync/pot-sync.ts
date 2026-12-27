import {
  required,
  DEFAULT_POT_SETTINGS,
  formatMoney,
  MS_PER_HOUR,
  planPots,
  potMonth,
  potOf,
  toIsoDate,
  type Account,
  type Pot,
  type PotPlan,
  type PotSettings,
  type PotSettingsInput,
  type PotTransfer,
  messageOf,
} from '@budget/core';
import type { BankService } from '#src/bank-service/bank-service.ts';
import { BadRequestError } from '#src/errors.ts';
import { log } from '#src/log.ts';
import { withLock } from '#src/lock.ts';
import type { PotTransferRecord } from '#src/repository/shared.ts';
import type { Repository } from '#src/repository/repository.ts';

import type { PaymentMade, PotGroup, PotList, PotStatus, PotSyncResult } from './types.ts';

const SETTINGS_KEY = 'pots';
const LOCK_KEY = 'potSyncLock';
export const POT_SYNC_LOCK = { holdMs: 120_000, waitMs: 25_000, pollMs: 500 };
const NO_POTS = 'The bank returned no pots';
const POTS_UNREAD = 'Couldn’t read the pots';

interface OnlyFor {
  importId: string;
  include: (move: PotTransfer) => boolean;
}

interface PotSyncParts {
  repository: Repository;
  bank: BankService;
  now: () => Date;
}

interface MakeTransferInput {
  transfer: PotTransfer;
  pot: PotPlan['pots'][number];
  accountId: string;
  only: OnlyFor | undefined;
}

export class PotSync {
  private readonly repository: Repository;
  private readonly bank: BankService;
  private readonly now: () => Date;

  public constructor({ repository, bank, now }: PotSyncParts) {
    this.repository = repository;
    this.bank = bank;
    this.now = now;
  }

  public async settings(): Promise<PotSettings> {
    const saved =
      (await this.repository.settings.getSetting<Partial<PotSettings>>(SETTINGS_KEY)) ?? {};
    const settings = { ...DEFAULT_POT_SETTINGS, ...saved };
    const accounts = await this.bank.potAccountIds();
    if (settings.accountId === null || !accounts.includes(settings.accountId)) {
      settings.accountId = accounts[0] ?? null;
    }
    return settings;
  }

  public async updateSettings(changes: PotSettingsInput): Promise<PotSettings> {
    await this.repository.pots.requirePotToHold(changes.laterPotId);
    const saved =
      (await this.repository.settings.getSetting<Partial<PotSettings>>(SETTINGS_KEY)) ?? {};
    await this.repository.settings.setSetting(SETTINGS_KEY, { ...saved, ...changes });
    return this.settings();
  }

  public async spendOn(accountId: string, categoryId: string | null): Promise<Account> {
    await this.repository.categories.requireCategory(categoryId, false);
    const { pot } = await this.repository.accounts.getAccount(accountId);
    const { laterPotId } = await this.settings();
    if (pot && categoryId !== null && pot.potId === laterPotId) {
      throw new BadRequestError(
        'This pot holds the money for later months. Choose another pot for that first.',
      );
    }
    await this.repository.pots.setPotSpending(accountId, categoryId);
    return this.repository.accounts.getAccount(accountId);
  }

  public async status(): Promise<PotStatus> {
    const [settings, accounts] = await Promise.all([
      this.settings(),
      this.repository.accounts.listAccounts(),
    ]);
    const potAccounts = new Set(await this.bank.potAccountIds());
    const status: PotStatus = {
      settings,
      accounts: accounts
        .filter((account) => potAccounts.has(account.id))
        .map(({ id, name }) => ({ id, name })),
      pots: [],
      plan: null,
      error: null,
    };
    if (settings.accountId === null) {
      return status;
    }
    try {
      const { pots, plan } = await this.plan(settings);
      if (pots.length === 0) {
        log.warn({ area: 'pots', accountId: settings.accountId }, NO_POTS);
      }
      Object.assign(status, { pots, plan });
    } catch (error) {
      log.error(
        { area: 'pots', accountId: settings.accountId, error: messageOf(error) },
        POTS_UNREAD,
      );
      status.error = messageOf(error);
    }
    return status;
  }

  public async list(): Promise<PotList> {
    const [settings, accounts, potAccounts] = await Promise.all([
      this.settings(),
      this.repository.accounts.listAccounts(),
      this.bank.potAccountIds(),
    ]);
    const groups = await Promise.all(
      accounts
        .filter((account) => potAccounts.includes(account.id))
        .map((account) => this.potsOf(account)),
    );
    return { accounts: groups, hiddenPotIds: settings.hiddenPotIds };
  }

  public async run({ justSynced = false } = {}): Promise<PotSyncResult> {
    return this.inTurn(undefined, justSynced);
  }

  public async newMonthDue(): Promise<boolean> {
    const { enabled, rolloverDays } = await this.settings();
    const now = this.now();
    const monthAt = (moment: Date) => potMonth(toIsoDate(moment), rolloverDays);
    return enabled && monthAt(now) !== monthAt(new Date(now.getTime() - MS_PER_HOUR));
  }

  public async bringInPayments(): Promise<number> {
    const { accountId } = await this.settings();
    return accountId === null ? 0 : this.bank.syncPotPayments(accountId);
  }

  public async repay({
    accountId,
    importId,
    potId: paidFrom,
  }: PaymentMade): Promise<PotSyncResult | null> {
    const { enabled } = await this.settings();
    if (!enabled) {
      return null;
    }
    const spent = await this.repository.pending.spentCategories(accountId, importId);
    if (spent.length === 0) {
      return null;
    }
    const [groups, categories] = await Promise.all([
      this.repository.categories.listGroups(),
      this.repository.categories.listCategories(),
    ]);
    const owing = new Set(
      categories
        .filter((category) => spent.includes(category.id))
        .map((category) => potOf(category, groups)),
    );
    owing.delete(paidFrom);
    owing.delete(null);
    if (owing.size === 0) {
      return null;
    }
    return this.inTurn({
      importId,
      include: ({ potId, amount }) => (amount < 0 ? owing.has(potId) : potId === paidFrom),
    });
  }

  private async plan(
    settings: PotSettings,
    include?: OnlyFor['include'],
  ): Promise<{ pots: Pot[]; plan: PotPlan }> {
    const accountId = required(settings.accountId);
    const today = toIsoDate(this.now());
    const [pots, mainBalance, settled, pending] = await Promise.all([
      this.bank.pots(accountId),
      this.bank.mainBalance(accountId),
      this.repository.budget.budgetInput(today),
      this.repository.pending.pendingSpending(),
    ]);
    const budget = { ...settled, transactions: [...settled.transactions, ...pending] };
    return { pots, plan: planPots({ budget, pots, settings, mainBalance, today, include }) };
  }

  private async freshId({
    move,
    potId,
    today,
  }: {
    move: string;
    potId: string;
    today: string;
  }): Promise<string> {
    const done = await this.repository.pots.donePotMoves(potId, today);
    const isSame = (id: string) => id === move || id.startsWith(`${move}#`);
    const times = done.filter((id) => isSame(id)).length;
    if (times === 0) {
      return move;
    }
    const last = required(done[0]);
    return isSame(last) ? last : `${move}#${String(times + 1)}`;
  }

  private inTurn(only?: OnlyFor, wasJustSynced = false): Promise<PotSyncResult> {
    return withLock({
      repository: this.repository,
      key: LOCK_KEY,
      times: POT_SYNC_LOCK,
      now: this.now,
      work: () => this.runLocked(only, wasJustSynced),
      busy: async () => {
        const { enabled } = await this.settings();
        return { live: enabled, busy: true, plan: null, made: [] };
      },
    });
  }

  private async runLocked(
    only: OnlyFor | undefined,
    wasJustSynced: boolean,
  ): Promise<PotSyncResult> {
    const settings = await this.settings();
    if (settings.accountId === null) {
      return { live: settings.enabled, plan: null, made: [] };
    }
    if (!wasJustSynced) {
      await this.bank.syncPotPayments(settings.accountId);
    }
    const { plan } = await this.plan(settings, only?.include);
    if (!settings.enabled) {
      return { live: false, plan, made: [] };
    }

    const made: PotTransferRecord[] = [];
    for (const transfer of plan.transfers) {
      const pot = required(plan.pots.find((candidate) => candidate.potId === transfer.potId));
      const record = await this.makeTransfer({
        transfer,
        pot,
        accountId: settings.accountId,
        only,
      });
      made.push(record);
      if (record.status === 'failed') {
        break;
      }
    }
    return { live: true, plan, made };
  }

  private async makeTransfer({
    transfer: { potId, amount },
    pot,
    accountId,
    only,
  }: MakeTransferInput): Promise<PotTransferRecord> {
    const today = toIsoDate(this.now());
    const move = [
      'budget',
      today,
      potId,
      pot.balance,
      pot.target,
      ...(only ? [only.importId] : []),
    ].join(':');
    const dedupeId = await this.freshId({ move, potId, today: `budget:${today}:` });
    const about = { potId, amount, dedupeId, balanceBefore: pot.balance };
    try {
      await this.bank.movePot({ accountId, potId, amount, dedupeId });
      return await this.repository.pots.recordPotTransfer({
        ...about,
        status: 'done',
        error: null,
      });
    } catch (error) {
      const refusal = messageOf(error);
      const message =
        amount < 0 && refusal.includes('insufficient_funds')
          ? await this.rememberMinimum(pot)
          : refusal;
      return this.repository.pots.recordPotTransfer({ ...about, status: 'failed', error: message });
    }
  }

  private async rememberMinimum({
    potId,
    name,
    balance,
  }: PotPlan['pots'][number]): Promise<string> {
    const { potMinimums } = await this.settings();
    await this.updateSettings({ potMinimums: { ...potMinimums, [potId]: balance } });
    return `Monzo wouldn’t let this money out of ${name}, so its minimum is now ${formatMoney({ amount: balance })}. Set it lower under Monzo pots if you know it.`;
  }

  private async potsOf({ id, name }: Account): Promise<PotGroup> {
    const group = { accountId: id, accountName: name };
    try {
      const pots = await this.bank.pots(id);
      if (pots.length === 0) {
        log.warn({ area: 'pots', accountId: id, name }, NO_POTS);
      }
      return { ...group, pots, error: null };
    } catch (error) {
      log.error({ area: 'pots', accountId: id, error: messageOf(error) }, POTS_UNREAD);
      return { ...group, pots: [], error: messageOf(error) };
    }
  }
}
