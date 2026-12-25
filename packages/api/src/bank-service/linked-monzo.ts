import { BadRequestError, NotFoundError, ReconnectRequiredError } from '../errors.ts';
import type { MonzoProvider } from '../monzo/provider.ts';
import type { LinkedAccount, Repository } from '../repository/index.ts';

/** Monzo, and the accounts linked to it. Without Monzo, when no client for it is set up, there are none. */
export class LinkedMonzo {
  constructor(
    private readonly repository: Repository,
    readonly monzo: MonzoProvider | null,
  ) {}

  require(): MonzoProvider {
    if (!this.monzo) {
      throw new BadRequestError('Syncing with Monzo is not set up. Set MONZO_CLIENT_ID and MONZO_CLIENT_SECRET to enable it.');
    }
    return this.monzo;
  }

  async accounts(): Promise<LinkedAccount[]> {
    return this.monzo ? this.repository.bankLinks.linkedAccounts() : [];
  }

  async account(accountId: string): Promise<LinkedAccount> {
    const account = await this.find(accountId);
    if (!account) throw new NotFoundError('Linked account', accountId);
    return account;
  }

  /** The linked account behind an account with pots, and Monzo to ask about them. */
  async withPots(accountId: string): Promise<{ account: LinkedAccount; monzo: MonzoProvider }> {
    const account = await this.find(accountId);
    if (!account || !this.monzo) throw new BadRequestError('That account has no pots the app can use.');
    return { account, monzo: this.monzo };
  }

  private async find(accountId: string): Promise<LinkedAccount | undefined> {
    return (await this.repository.bankLinks.linkedAccounts()).find((candidate) => candidate.id === accountId);
  }

  /** Asks Monzo something, marking the link expired if it says access has lapsed. */
  async ask<T>(linkId: string, call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof ReconnectRequiredError) await this.repository.bankLinks.updateBankLink(linkId, { status: 'expired' });
      throw error;
    }
  }
}
