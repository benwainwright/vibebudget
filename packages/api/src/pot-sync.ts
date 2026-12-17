import {
  DEFAULT_POT_SETTINGS,
  formatMoney,
  planPots,
  toIsoDate,
  type Pot,
  type PotPlan,
  type PotSettings,
  type PotSettingsInput,
} from '@budget/core';
import type { BankService } from './bank-service.ts';
import type { PotTransferRecord, Repository } from './repository/index.ts';

const SETTINGS_KEY = 'pots';
/**
 * How long a move can take to show in its pot. Monzo can hold a savings pot's
 * withdrawal back, by up to 95 days for a notice account.
 */
export const WAITING_DAYS = 100;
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
    const saved = (await this.repository.getSetting<Partial<PotSettings>>(SETTINGS_KEY)) ?? {};
    const settings = { ...DEFAULT_POT_SETTINGS, ...saved };
    const accounts = await this.bank.potAccountIds();
    if (settings.accountId === null || !accounts.includes(settings.accountId)) settings.accountId = accounts[0] ?? null;
    return settings;
  }

  async updateSettings(changes: PotSettingsInput): Promise<PotSettings> {
    const saved = (await this.repository.getSetting<Partial<PotSettings>>(SETTINGS_KEY)) ?? {};
    await this.repository.setSetting(SETTINGS_KEY, { ...saved, ...changes });
    return this.settings();
  }

  /**
   * Plans as if moves the bank has taken but not yet carried out were done,
   * so a pot that pays out slowly isn't asked for the same money again. Each
   * pot's latest move is waiting while its balance is still nearer where it
   * started than where the move leaves it (interest can nudge it either way).
   */
  private async plan(settings: PotSettings): Promise<{ pots: Pot[]; plan: PotPlan; waiting: Set<string> }> {
    const accountId = settings.accountId as string;
    const since = new Date(this.now().getTime() - WAITING_DAYS * 86_400_000).toISOString();
    const [pots, mainBalance, budget, moves] = await Promise.all([
      this.bank.pots(accountId),
      this.bank.mainBalance(accountId),
      this.repository.budgetInput(toIsoDate(this.now())),
      this.repository.potTransfersSince(since),
    ]);
    const waiting = new Set<string>();
    const planned = pots.map((pot) => {
      // Newest first. Deposits land straight away; withdrawals from a pot are taken to land in
      // the order they were made, so once one has, the ones before it have too. Each move's
      // starting balance already counts the moves still waiting when it was made.
      let landedSince = 0;
      let pending = 0;
      for (const move of moves.filter((candidate) => candidate.potId === pot.id)) {
        if (move.amount > 0 || move.balanceBefore === null) {
          landedSince += move.amount;
          continue;
        }
        const balance = pot.balance - landedSince;
        if (Math.abs(balance - move.balanceBefore) >= Math.abs(balance - (move.balanceBefore + move.amount))) break;
        waiting.add(move.id);
        pending += move.amount;
      }
      return { ...pot, balance: pot.balance + pending };
    });
    return { pots, waiting, plan: planPots({ budget, pots: planned, settings, mainBalance, today: toIsoDate(this.now()) }) };
  }

  async status(): Promise<PotStatus> {
    const [settings, accounts, recent] = await Promise.all([
      this.settings(),
      this.repository.listAccounts(),
      this.repository.recentPotTransfers(RECENT_TRANSFERS),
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
      const { pots, plan, waiting } = await this.plan(settings);
      if (pots.length === 0) console.warn(`The bank returned no pots for account ${settings.accountId}`);
      Object.assign(status, { pots, plan, recent: recent.map((move) => ({ ...move, waiting: waiting.has(move.id) })) });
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
      this.repository.listAccounts(),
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
   * couldn't be emptied never leaves the account short.
   */
  async run(): Promise<PotSyncResult> {
    const token = crypto.randomUUID();
    const deadline = Date.now() + POT_SYNC_LOCK.waitMs;
    const claim = () =>
      this.repository.claimLock(
        LOCK_KEY,
        token,
        this.now().toISOString(),
        new Date(this.now().getTime() + POT_SYNC_LOCK.holdMs).toISOString(),
      );
    while (!(await claim())) {
      if (Date.now() >= deadline) {
        const settings = await this.settings();
        return { live: settings.enabled, busy: true, plan: null, made: [] };
      }
      await new Promise((resolve) => setTimeout(resolve, POT_SYNC_LOCK.pollMs));
    }
    try {
      return await this.runLocked();
    } finally {
      await this.repository.releaseLock(LOCK_KEY, token);
    }
  }

  private async runLocked(): Promise<PotSyncResult> {
    const settings = await this.settings();
    if (settings.accountId === null) return { live: settings.enabled, plan: null, made: [] };
    const { plan } = await this.plan(settings);
    if (!settings.enabled) return { live: false, plan, made: [] };

    const today = toIsoDate(this.now());
    const made: PotTransferRecord[] = [];
    for (const transfer of plan.transfers) {
      const pot = plan.pots.find((candidate) => candidate.potId === transfer.potId) as PotPlan['pots'][number];
      // The same move from the same starting point on the same day is only made once, even if two syncs overlap.
      const dedupeId = ['budget', today, transfer.potId, pot.balance, pot.target].join(':');
      try {
        await this.bank.movePot(settings.accountId, transfer.potId, transfer.amount, dedupeId);
        made.push(
          await this.repository.recordPotTransfer({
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
          await this.repository.recordPotTransfer({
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
