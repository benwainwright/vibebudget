import { valueIfKnown } from '@budget/core';
import { messageOf } from '#src/errors.ts';
import { HttpStatus } from '#src/http-status.ts';
import { logEvent } from '#src/log.ts';
import { MonzoError } from '#src/monzo/monzo-error.ts';
import type { MonzoClient } from '#src/monzo/client.ts';
import { Seal } from '#src/seal.ts';
import type { WatchStore } from './store.ts';
import { SOON_MS } from './timing.ts';

export interface WatchedAccount {
  externalId: string;
  accessToken: string;
}

export interface Seen {
  accounts: WatchedAccount[];
  holding: string;
}

interface KeptFor extends Seen {
  syncBy: number;
}

interface Kept {
  people: Record<string, KeptFor>;
}

const NOTHING_KEPT = 'nothing to compare with';

const hasAccessRunOut = (error: unknown): boolean =>
  error instanceof MonzoError && (error.status === HttpStatus.Unauthorized || error.status === HttpStatus.Forbidden);

export type Due = (personId: string) => string | null;

interface BankWatchParts {
  store: WatchStore;
  secret: string;
  client: MonzoClient;
  now?: () => number;
}

export class BankWatch {
  private readonly seal: Seal;
  private readonly store: WatchStore;
  private readonly client: MonzoClient;
  private readonly now: () => number;

  public constructor({ store, secret, client, now = Date.now }: BankWatchParts) {
    this.store = store;
    this.client = client;
    this.now = now;
    this.seal = new Seal('bank-watch', secret);
  }

  public async due(): Promise<Due | null> {
    const people = await this.kept();
    if (!people) {
      return () => NOTHING_KEPT;
    }
    const answers = await Promise.all(Object.entries(people).map(async ([id, kept]) => [id, await this.why(kept)] as const));
    if (answers.every(([, reason]) => reason === null)) {
      return null;
    }
    const reasons = new Map(answers);
    return (personId) => {
      const kept = valueIfKnown(people, personId);
      if (!kept) {
        return NOTHING_KEPT;
      }
      return reasons.get(personId) ?? (this.now() >= kept.syncBy - SOON_MS ? 'soon due, along with someone else' : null);
    };
  }

  public async look(accounts: WatchedAccount[]): Promise<Seen> {
    const holding = await Promise.all(accounts.map((account) => this.held(account)));
    return { accounts, holding: JSON.stringify(holding) };
  }

  public async remember({ personId, seen, waitMs }: { personId: string; seen: Seen | null; waitMs: number }): Promise<void> {
    await this.save({
      ...(await this.kept()),
      [personId]: { ...(seen ?? { accounts: [], holding: '[]' }), syncBy: this.now() + waitMs },
    });
  }

  public async keepOnly(personIds: readonly string[]): Promise<void> {
    const people = (await this.kept()) ?? {};
    const left = Object.entries(people).filter(([id]) => personIds.includes(id));
    if (left.length < Object.keys(people).length) {
      await this.save(Object.fromEntries(left));
    }
  }

  private async kept(): Promise<Kept['people'] | null> {
    const stored = await this.store.get();
    const opened = stored === null ? null : this.seal.open(stored);
    return opened === null ? null : (JSON.parse(opened) as Kept).people;
  }

  private async why({ accounts, holding, syncBy }: KeptFor): Promise<string | null> {
    if (this.now() >= syncBy) {
      return 'none for a while';
    }
    try {
      const seen = await this.look(accounts);
      return seen.holding === holding ? null : 'money moved';
    } catch (error) {
      if (hasAccessRunOut(error)) {
        return 'access ran out';
      }
      logEvent({ area: 'sync', message: 'Couldn’t check the bank for changes', details: { error: messageOf(error) } });
      return null;
    }
  }

  private async held({ externalId, accessToken }: WatchedAccount) {
    const [{ balance }, pots] = await Promise.all([
      this.client.balance(accessToken, externalId),
      this.client.pots(accessToken, externalId),
    ]);
    return [balance, ...pots.filter((pot) => !pot.deleted).map((pot) => [pot.id, pot.balance])];
  }

  private async save(people: Kept['people']): Promise<void> {
    await this.store.set(this.seal.close(JSON.stringify({ people })));
  }
}
