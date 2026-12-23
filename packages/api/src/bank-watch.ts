import type { BankService } from './bank-service.ts';
import { ReconnectRequiredError } from './errors.ts';
import { logEvent } from './log.ts';
import type { LinkedAccount } from './repository/index.ts';

/**
 * How long a quick sync can go without being needed before it runs anyway,
 * for what doesn't change a balance, such as a payment settling.
 */
export const QUIET_MS = 60 * 60 * 1000;
/** How long after a sync fails before trying again. */
export const RETRY_MS = 10 * 60 * 1000;

/**
 * Decides, every minute, whether there's anything to sync, by asking the bank
 * what the account and its pots hold. What it last saw is kept in memory, not
 * in the database, which sleeps (and costs nothing) while nothing happens.
 */
export class BankWatch {
  private accounts: LinkedAccount[] | null = null;
  private seen = '';
  /** When to sync next, even if nothing has moved. */
  private syncBy = 0;
  /** Whether the bank wants you to reconnect, so there's no use asking it. */
  private lapsed = false;

  constructor(
    private readonly bank: BankService,
    private readonly now: () => Date,
  ) {}

  /** The accounts to sync, and why; null when nothing has changed. */
  async due(): Promise<{ accountIds: string[]; why: string } | null> {
    const time = this.now().getTime();
    const why = this.accounts === null ? 'just started' : time >= this.syncBy ? 'none for a while' : null;
    if (why) {
      this.accounts = await this.bank.accountsWithPots();
      this.syncBy = time + QUIET_MS;
      this.lapsed = false;
    }
    if (this.lapsed) return null;
    const accounts = this.accounts as LinkedAccount[];
    try {
      const looks = await this.bank.glance(accounts);
      if (!why && looks === this.seen) return null;
      this.seen = looks;
    } catch (error) {
      // Syncing says what's wrong in the app, if it's still wrong by then.
      this.lapsed = error instanceof ReconnectRequiredError;
      logEvent('sync', 'Couldn’t check the bank for changes', { error: (error as Error).message });
      if (!why) return null;
    }
    return accounts.length === 0 ? null : { accountIds: accounts.map((account) => account.id), why: why ?? 'money moved' };
  }

  /** Tries again before long, after a sync that failed, unless it can't work until you reconnect. */
  retry(): void {
    if (!this.lapsed) this.syncBy = this.now().getTime() + RETRY_MS;
  }
}
