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
/**
 * Only one sync moves money at a time: two planning from the same balances
 * would each make their own moves. One that finds another running waits for
 * it, then plans from what it left. A lock left by a run that died runs out.
 */
export const POT_SYNC_LOCK = { holdMs: 120_000, waitMs: 25_000, pollMs: 500 };
/** How many past transfers the pots page shows. */
const RECENT_TRANSFERS = 20;

export interface PotAccount {
  id: string;
  name: string;
}

export interface PotStatus {
  settings: PotSettings;
  /** Linked accounts whose bank has pots. */
  accounts: PotAccount[];
  pots: Pot[];
  /** What a sync would do now; null when there is no account or the bank can't be reached. */
  plan: PotPlan | null;
  /** Why the pots couldn't be read, if they couldn't. */
  error: string | null;
  recent: PotTransferRecord[];
}

/** The pots in one account, for the sidebar. */
export interface PotGroup {
  accountId: string;
  accountName: string;
  pots: Pot[];
  /** Why the pots couldn't be read, if they couldn't. */
  error: string | null;
}

export interface PotList {
  accounts: PotGroup[];
  hiddenPotIds: string[];
}

export interface PotSyncResult {
  /** False when moving money is switched off: nothing was moved. */
  live: boolean;
  /** True when another sync was still moving money, so this one gave up without moving any. */
  busy?: boolean;
  plan: PotPlan | null;
  made: PotTransferRecord[];
}

/** A payment the bank just told the app about. */
export interface PaymentMade {
  accountId: string;
  importId: string;
  /** The pot it was paid from; null for one from the account itself. */
  potId: string | null;
}

/** Limits a sync to what one payment needs. */
interface OnlyFor {
  /** The payment's id at the bank. */
  importId: string;
  include: (move: PotTransfer) => boolean;
}

/**
 * Keeps the bank's pots in step with the budget. Until it's switched on it
 * only works out the transfers it would make, so you can check them first.
 */
export class PotSync {
  constructor(
    private readonly repository: Repository,
    private readonly bank: BankService,
    private readonly now: () => Date,
  ) {}

  /** The saved settings. The account defaults to the first one with pots. */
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

  /** Makes money put in a pot count as spent on a category, or with none, makes it transfers again. */
  async spendOn(accountId: string, categoryId: string | null): Promise<Account> {
    await this.repository.categories.requireCategory(categoryId, false);
    const { pot } = await this.repository.accounts.getAccount(accountId);
    if (categoryId !== null && pot && pot.potId === (await this.settings()).laterPotId) {
      throw new BadRequestError('This pot holds the money for later months. Choose another pot for that first.');
    }
    await this.repository.pots.setPotSpending(accountId, categoryId);
    return this.repository.accounts.getAccount(accountId);
  }

  /**
   * What each pot should hold, and the moves that get it there. Card payments
   * still pending count as spent, as the bank has already taken the money:
   * otherwise it would sit in the pot until they settle, days later.
   */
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

  /** Every pot in every account that has them, whether or not the budget uses them. */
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

  /**
   * Moves money so each pot holds what the budget says. Withdrawals go first
   * so deposits have the money; the first failure stops the run, so a pot that
   * couldn't be emptied never leaves the account short. `justSynced` says a
   * sync has already brought in what the pots have paid.
   */
  async run({ justSynced = false } = {}): Promise<PotSyncResult> {
    return this.inTurn(undefined, justSynced);
  }

  /** Whether the pots began holding a new month's money within the last hour, so it's due to move now. */
  async newMonthDue(): Promise<boolean> {
    const { enabled, rolloverDays } = await this.settings();
    const now = this.now();
    const monthAt = (moment: Date) => potMonth(toIsoDate(moment), rolloverDays);
    return enabled && monthAt(now) !== monthAt(new Date(now.getTime() - MS_PER_HOUR));
  }

  /**
   * Brings in what's been paid from the pots themselves, so the moves shown
   * before they're made allow for it. Returns how many payments are new.
   */
  async bringInPayments(): Promise<number> {
    const { accountId } = await this.settings();
    return accountId === null ? 0 : this.bank.syncPotPayments(accountId);
  }

  /**
   * Pays a payment back from the pot its category belongs to, when it was made
   * from the account or another pot. Only takes money out of the category's
   * pot, and puts it in the pot that paid, so other moves you haven't confirmed
   * yet aren't made along with it. Null when there's nothing to put right.
   */
  async repay({ accountId, importId, potId: paidFrom }: PaymentMade): Promise<PotSyncResult | null> {
    if (!(await this.settings()).enabled) return null;
    const spent = await this.repository.pending.spentCategories(accountId, importId);
    if (spent.length === 0) return null;
    const [groups, categories] = await Promise.all([this.repository.categories.listGroups(), this.repository.categories.listCategories()]);
    const owing = new Set(categories.filter((category) => spent.includes(category.id)).map((category) => potOf(category, groups)));
    // One paid from its own pot is right already, and the bank may not have taken it out of the pot yet.
    owing.delete(paidFrom);
    owing.delete(null);
    if (owing.size === 0) return null;
    return this.inTurn({
      importId,
      include: ({ potId, amount }) => (amount < 0 ? owing.has(potId) : potId === paidFrom),
    });
  }

  /**
   * A move's id for the bank, which ignores one it has seen. The pot's last
   * move today keeps its id if it comes up again, as the balance read may be
   * from before it. But once the pot has moved some other way since, such as
   * when you undo a change and then make it again, it's a new move, so it's
   * numbered.
   */
  private async freshId(move: string, potId: string, today: string): Promise<string> {
    const done = await this.repository.pots.donePotMoves(potId, today);
    const isSame = (id: string) => id === move || id.startsWith(`${move}#`);
    const times = done.filter(isSame).length;
    if (times === 0) return move;
    return isSame(done[0] as string) ? (done[0] as string) : `${move}#${String(times + 1)}`;
  }

  private inTurn(only?: OnlyFor, justSynced = false): Promise<PotSyncResult> {
    return withLock(
      this.repository,
      LOCK_KEY,
      POT_SYNC_LOCK,
      this.now,
      () => this.runLocked(only, justSynced),
      async () => ({ live: (await this.settings()).enabled, busy: true, plan: null, made: [] }),
    );
  }

  private async runLocked(only: OnlyFor | undefined, justSynced: boolean): Promise<PotSyncResult> {
    const settings = await this.settings();
    if (settings.accountId === null) return { live: settings.enabled, plan: null, made: [] };
    // First, or what a pot has paid would be put back into it.
    if (!justSynced) await this.bank.syncPotPayments(settings.accountId);
    const { plan } = await this.plan(settings, only?.include);
    if (!settings.enabled) return { live: false, plan, made: [] };

    const today = toIsoDate(this.now());
    const made: PotTransferRecord[] = [];
    for (const transfer of plan.transfers) {
      const pot = plan.pots.find((candidate) => candidate.potId === transfer.potId) as PotPlan['pots'][number];
      // The same move from the same starting point on the same day is only made once, even if two syncs overlap.
      // Two payments can each need the same move, once the pot has been topped up between them, so theirs name the payment.
      const move = ['budget', today, transfer.potId, pot.balance, pot.target, ...(only ? [only.importId] : [])].join(':');
      const dedupeId = await this.freshId(move, transfer.potId, `budget:${today}:`);
      try {
        await this.bank.movePot(settings.accountId, transfer.potId, transfer.amount, dedupeId);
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
        // Monzo refuses to take a pot below a minimum it keeps, such as a savings pot's, without
        // saying what the minimum is. So from now on leave in what's there, until it's set lower.
        if (transfer.amount < 0 && /insufficient_funds/.test(message)) {
          await this.updateSettings({ potMinimums: { ...settings.potMinimums, [transfer.potId]: pot.balance } });
          message = `Monzo wouldn’t let this money out of ${pot.name}, so its minimum is now ${formatMoney(pot.balance)}. Set it lower under Monzo pots if you know it.`;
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
}
