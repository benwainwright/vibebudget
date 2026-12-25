import {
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
} from '@budget/core';
import type { BankService } from '../bank-service/index.ts';
import { BadRequestError } from '../errors.ts';
import { withLock } from '../lock.ts';
import type { PotTransferRecord, Repository } from '../repository/index.ts';

const SETTINGS_KEY = 'pots';
const LOCK_KEY = 'potSyncLock';
export const POT_SYNC_LOCK = { holdMs: 120_000, waitMs: 25_000, pollMs: 500 };
const RECENT_TRANSFERS = 20;

export interface PotAccount {
  id: string;
  name: string;
}

export interface PotStatus {
  settings: PotSettings;
  accounts: PotAccount[];
  pots: Pot[];
  plan: PotPlan | null;
  error: string | null;
  recent: PotTransferRecord[];
}

export interface PotGroup {
  accountId: string;
  accountName: string;
  pots: Pot[];
  error: string | null;
}

export interface PotList {
  accounts: PotGroup[];
  hiddenPotIds: string[];
}

export interface PotSyncResult {
  live: boolean;
  busy?: boolean;
  plan: PotPlan | null;
  made: PotTransferRecord[];
}

export interface PaymentMade {
  accountId: string;
  importId: string;
  potId: string | null;
}

interface OnlyFor {
  importId: string;
  include: (move: PotTransfer) => boolean;
}

export class PotSync {
  constructor(
    private readonly repository: Repository,
    private readonly bank: BankService,
    private readonly now: () => Date,
  ) {}

  private async plan(settings: PotSettings, include?: OnlyFor['include']): Promise<{ pots: Pot[]; plan: PotPlan }> {
    const accountId = settings.accountId as string;
    const [pots, mainBalance, settled, pending] = await Promise.all([
      this.bank.pots(accountId),
      this.bank.mainBalance(accountId),
      this.repository.budget.budgetInput(toIsoDate(this.now())),
      this.repository.pending.pendingSpending(),
    ]);
    const budget = { ...settled, transactions: [...settled.transactions, ...pending] };
    return { pots, plan: planPots({ budget, pots, settings, mainBalance, today: toIsoDate(this.now()), include }) };
  }

  private async freshId({ move, potId, today }: { move: string; potId: string; today: string }): Promise<string> {
    const done = await this.repository.pots.donePotMoves(potId, today);
    const isSame = (id: string) => id === move || id.startsWith(`${move}#`);
    const times = done.filter(isSame).length;
    if (times === 0) return move;
    return isSame(done[0] as string) ? (done[0] as string) : `${move}#${String(times + 1)}`;
  }

  private inTurn(only?: OnlyFor, wasJustSynced = false): Promise<PotSyncResult> {
    return withLock({
      repository: this.repository,
      key: LOCK_KEY,
      times: POT_SYNC_LOCK,
      now: this.now,
      work: () => this.runLocked(only, wasJustSynced),
      busy: async () => ({ live: (await this.settings()).enabled, busy: true, plan: null, made: [] }),
    });
  }

  private async runLocked(only: OnlyFor | undefined, wasJustSynced: boolean): Promise<PotSyncResult> {
    const settings = await this.settings();
    if (settings.accountId === null) return { live: settings.enabled, plan: null, made: [] };
    if (!wasJustSynced) await this.bank.syncPotPayments(settings.accountId);
    const { plan } = await this.plan(settings, only?.include);
    if (!settings.enabled) return { live: false, plan, made: [] };

    const today = toIsoDate(this.now());
    const made: PotTransferRecord[] = [];
    for (const transfer of plan.transfers) {
      const pot = plan.pots.find((candidate) => candidate.potId === transfer.potId) as PotPlan['pots'][number];
      const move = ['budget', today, transfer.potId, pot.balance, pot.target, ...(only ? [only.importId] : [])].join(':');
      const dedupeId = await this.freshId({ move, potId: transfer.potId, today: `budget:${today}:` });
      try {
        await this.bank.movePot({ accountId: settings.accountId, potId: transfer.potId, amount: transfer.amount, dedupeId });
        made.push(
          await this.repository.pots.recordPotTransfer({
            potId: transfer.potId,
            amount: transfer.amount,
            dedupeId,
            balanceBefore: pot.balance,
            status: 'done',
            error: null,
          }),
        );
      } catch (error) {
        let message = (error as Error).message;
        if (transfer.amount < 0 && /insufficient_funds/.test(message)) {
          await this.updateSettings({ potMinimums: { ...settings.potMinimums, [transfer.potId]: pot.balance } });
          message = `Monzo wouldn’t let this money out of ${pot.name}, so its minimum is now ${formatMoney({ amount: pot.balance })}. Set it lower under Monzo pots if you know it.`;
        }
        made.push(
          await this.repository.pots.recordPotTransfer({
            potId: transfer.potId,
            amount: transfer.amount,
            dedupeId,
            balanceBefore: pot.balance,
            status: 'failed',
            error: message,
          }),
        );
        break;
      }
    }
    return { live: true, plan, made };
  }

  async settings(): Promise<PotSettings> {
    const saved = (await this.repository.settings.getSetting<Partial<PotSettings>>(SETTINGS_KEY)) ?? {};
    const settings = { ...DEFAULT_POT_SETTINGS, ...saved };
    const accounts = await this.bank.potAccountIds();
    if (settings.accountId === null || !accounts.includes(settings.accountId)) settings.accountId = accounts[0] ?? null;
    return settings;
  }

  async updateSettings(changes: PotSettingsInput): Promise<PotSettings> {
    await this.repository.pots.requirePotToHold(changes.laterPotId);
    const saved = (await this.repository.settings.getSetting<Partial<PotSettings>>(SETTINGS_KEY)) ?? {};
    await this.repository.settings.setSetting(SETTINGS_KEY, { ...saved, ...changes });
    return this.settings();
  }

  async spendOn(accountId: string, categoryId: string | null): Promise<Account> {
    await this.repository.categories.requireCategory(categoryId, false);
    const { pot } = await this.repository.accounts.getAccount(accountId);
    if (categoryId !== null && pot && pot.potId === (await this.settings()).laterPotId) {
      throw new BadRequestError('This pot holds the money for later months. Choose another pot for that first.');
    }
    await this.repository.pots.setPotSpending(accountId, categoryId);
    return this.repository.accounts.getAccount(accountId);
  }

  async status(): Promise<PotStatus> {
    const [settings, accounts, recent] = await Promise.all([
      this.settings(),
      this.repository.accounts.listAccounts(),
      this.repository.pots.recentPotTransfers(RECENT_TRANSFERS),
    ]);
    const potAccounts = new Set(await this.bank.potAccountIds());
    const status: PotStatus = {
      settings,
      accounts: accounts.filter((account) => potAccounts.has(account.id)).map(({ id, name }) => ({ id, name })),
      pots: [],
      plan: null,
      error: null,
      recent,
    };
    if (settings.accountId === null) return status;
    try {
      const { pots, plan } = await this.plan(settings);
      if (pots.length === 0) console.warn(`The bank returned no pots for account ${settings.accountId}`);
      Object.assign(status, { pots, plan });
    } catch (error) {
      console.error(`Couldn’t read the pots for account ${settings.accountId}: ${(error as Error).message}`);
      status.error = (error as Error).message;
    }
    return status;
  }

  async list(): Promise<PotList> {
    const [settings, accounts, potAccounts] = await Promise.all([
      this.settings(),
      this.repository.accounts.listAccounts(),
      this.bank.potAccountIds(),
    ]);
    const groups = await Promise.all(
      accounts
        .filter((account) => potAccounts.includes(account.id))
        .map(async (account): Promise<PotGroup> => {
          try {
            const pots = await this.bank.pots(account.id);
            if (pots.length === 0) console.warn(`The bank returned no pots for account ${account.id} (${account.name})`);
            return { accountId: account.id, accountName: account.name, pots, error: null };
          } catch (error) {
            console.error(`Couldn’t read the pots for account ${account.id}: ${(error as Error).message}`);
            return { accountId: account.id, accountName: account.name, pots: [], error: (error as Error).message };
          }
        }),
    );
    return { accounts: groups, hiddenPotIds: settings.hiddenPotIds };
  }

  async run({ justSynced = false } = {}): Promise<PotSyncResult> {
    return this.inTurn(undefined, justSynced);
  }

  async newMonthDue(): Promise<boolean> {
    const { enabled, rolloverDays } = await this.settings();
    const now = this.now();
    const monthAt = (moment: Date) => potMonth(toIsoDate(moment), rolloverDays);
    return enabled && monthAt(now) !== monthAt(new Date(now.getTime() - MS_PER_HOUR));
  }

  async bringInPayments(): Promise<number> {
    const { accountId } = await this.settings();
    return accountId === null ? 0 : this.bank.syncPotPayments(accountId);
  }

  async repay({ accountId, importId, potId: paidFrom }: PaymentMade): Promise<PotSyncResult | null> {
    if (!(await this.settings()).enabled) return null;
    const spent = await this.repository.pending.spentCategories(accountId, importId);
    if (spent.length === 0) return null;
    const [groups, categories] = await Promise.all([this.repository.categories.listGroups(), this.repository.categories.listCategories()]);
    const owing = new Set(categories.filter((category) => spent.includes(category.id)).map((category) => potOf(category, groups)));
    owing.delete(paidFrom);
    owing.delete(null);
    if (owing.size === 0) return null;
    return this.inTurn({
      importId,
      include: ({ potId, amount }) => (amount < 0 ? owing.has(potId) : potId === paidFrom),
    });
  }
}
