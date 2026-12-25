import { messageOf } from '../errors.ts';
import { HttpStatus } from '../http-status.ts';
import { logEvent } from '../log.ts';
import { MonzoError, type MonzoClient } from '../monzo/client.ts';
import { Seal } from '../seal.ts';
import type { WatchStore } from './store.ts';
import { SOON_MS } from './timing.ts';

/** An account to ask Monzo about, and the access to ask with. */
export interface WatchedAccount {
  externalId: string;
  accessToken: string;
}

/** What Monzo said the accounts and their pots held just before a sync. */
export interface Seen {
  accounts: WatchedAccount[];
  holding: string;
}

interface KeptFor extends Seen {
  /** When to sync next, even if nothing has moved. */
  syncBy: number;
}

/** What was seen of each person's bank, by their id. */
interface Kept {
  people: Record<string, KeptFor>;
}

/** Why to sync someone whose bank hasn't been seen before. */
const NOTHING_KEPT = 'nothing to compare with';

const accessRanOut = (error: unknown): boolean =>
  error instanceof MonzoError && (error.status === HttpStatus.Unauthorized || error.status === HttpStatus.Forbidden);

/** Tells why to sync someone's bank now, or null when there's no need. */
export type Due = (personId: string) => string | null;

/**
 * Decides, every minute, whether there's anything to sync, by asking Monzo
 * what the accounts and their pots hold. It works without the database, which
 * sleeps (and costs nothing) while nothing happens. It never renews access
 * to Monzo, which has to be saved there: when that runs out, it's time to sync.
 * What it keeps for everyone is under one key, so a quiet minute reads it once.
 */
export class BankWatch {
  private readonly seal: Seal;

  constructor(
    private readonly store: WatchStore,
    secret: string,
    private readonly client: MonzoClient,
    private readonly now: () => number = Date.now,
  ) {
    this.seal = new Seal('bank-watch', secret);
  }

  private async kept(): Promise<Kept['people'] | null> {
    const stored = await this.store.get();
    const opened = stored === null ? null : this.seal.open(stored);
    return opened === null ? null : (JSON.parse(opened) as Kept).people;
  }

  /**
   * Whose bank to sync now, or null when there's no need for anyone's.
   *
   * When it's time for one person, it's also time for anyone who would be due
   * soon and anyone new, since the database is awake by then: otherwise each
   * person would wake it at a different time of the hour.
   */
  async due(): Promise<Due | null> {
    const people = await this.kept();
    if (!people) return () => NOTHING_KEPT;
    const reasons = new Map(await Promise.all(Object.entries(people).map(async ([id, kept]) => [id, await this.why(kept)] as const)));
    if ([...reasons.values()].every((reason) => reason === null)) return null;
    return (personId) => {
      const kept = people[personId];
      if (!kept) return NOTHING_KEPT;
      return reasons.get(personId) ?? (this.now() >= kept.syncBy - SOON_MS ? 'soon due, along with someone else' : null);
    };
  }

  private async why({ accounts, holding, syncBy }: KeptFor): Promise<string | null> {
    if (this.now() >= syncBy) return 'none for a while';
    try {
      return (await this.look(accounts)).holding === holding ? null : 'money moved';
    } catch (error) {
      if (accessRanOut(error)) return 'access ran out';
      logEvent('sync', 'Couldn’t check the bank for changes', { error: messageOf(error) });
      return null;
    }
  }

  /** What the accounts and their pots hold now. */
  async look(accounts: WatchedAccount[]): Promise<Seen> {
    const holding = await Promise.all(accounts.map((account) => this.held(account)));
    return { accounts, holding: JSON.stringify(holding) };
  }

  /** The balances of an account and each of its pots. */
  private async held({ externalId, accessToken }: WatchedAccount) {
    const [{ balance }, pots] = await Promise.all([
      this.client.balance(accessToken, externalId),
      this.client.pots(accessToken, externalId),
    ]);
    return [balance, ...pots.filter((pot) => !pot.deleted).map((pot) => [pot.id, pot.balance])];
  }

  /**
   * Keeps what was seen of someone's bank, to compare with. With null, it only
   * waits: there's no use asking Monzo. If two syncs save at once and one is
   * lost, that person is synced once more than needed.
   */
  async remember(personId: string, seen: Seen | null, waitMs: number): Promise<void> {
    await this.save({
      ...(await this.kept()),
      [personId]: { ...(seen ?? { accounts: [], holding: '[]' }), syncBy: this.now() + waitMs },
    });
  }

  /** Stops watching for anyone but these people, as someone removed would otherwise always be due. */
  async keepOnly(personIds: readonly string[]): Promise<void> {
    const people = (await this.kept()) ?? {};
    const left = Object.entries(people).filter(([id]) => personIds.includes(id));
    if (left.length < Object.keys(people).length) await this.save(Object.fromEntries(left));
  }

  private async save(people: Kept['people']): Promise<void> {
    await this.store.set(this.seal.close(JSON.stringify({ people })));
  }
}
