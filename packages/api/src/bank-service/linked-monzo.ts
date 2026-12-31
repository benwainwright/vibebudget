import { BadRequestError, NotFoundError, ReconnectRequiredError } from '#src/errors.ts';
import type { MonzoProvider } from '#src/monzo/provider.ts';
import type { LinkedAccount } from '#src/repository/shared.ts';
import type { Repository } from '#src/repository/repository.ts';

export class LinkedMonzo {
  public constructor(
    private readonly repository: Repository,
    public readonly monzo: MonzoProvider | null,
  ) {}

  public require(): MonzoProvider {
    if (!this.monzo) {
      throw new BadRequestError('Syncing with Monzo isn’t set up. Set MONZO_CLIENT_ID and MONZO_CLIENT_SECRET to enable it.');
    }
    return this.monzo;
  }

  public async listAccounts(): Promise<LinkedAccount[]> {
    return this.monzo ? this.repository.bankLinks.listLinkedAccounts() : [];
  }

  public async getAccount(accountId: string): Promise<LinkedAccount> {
    const account = await this.findAccount(accountId);
    if (!account) {
      throw new NotFoundError('Linked account', accountId);
    }
    return account;
  }

  public async withPots(accountId: string): Promise<{ account: LinkedAccount; monzo: MonzoProvider }> {
    const account = await this.findAccount(accountId);
    if (!account || !this.monzo) {
      throw new BadRequestError('That account has no pots the app can use.');
    }
    return { account, monzo: this.monzo };
  }

  public async ask<Value>(linkId: string, call: () => Promise<Value>): Promise<Value> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof ReconnectRequiredError) {
        await this.repository.bankLinks.updateBankLink(linkId, { status: 'expired' });
      }
      throw error;
    }
  }

  private async findAccount(accountId: string): Promise<LinkedAccount | undefined> {
    const linkedAccounts = await this.repository.bankLinks.listLinkedAccounts();
    return linkedAccounts.find((candidate) => candidate.id === accountId);
  }
}
