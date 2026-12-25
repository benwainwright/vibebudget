import type { WebhookStatus } from '@budget/core';
import type { Repository } from '#src/repository/repository.ts';

const statusKey = (accountId: string) => `webhook-status:${accountId}`;

export class WebhookStatuses {
  public constructor(private readonly repository: Repository) {}

  public async list(): Promise<WebhookStatus[]> {
    const accounts = await this.repository.bankLinks.linkedAccounts();
    return Promise.all(accounts.map((account) => this.of(account.id)));
  }

  public async note(accountId: string, change: Partial<WebhookStatus>): Promise<void> {
    await this.repository.settings.setSetting(statusKey(accountId), { ...(await this.of(accountId)), ...change });
  }

  private async of(accountId: string): Promise<WebhookStatus> {
    const saved = await this.repository.settings.getSetting<Partial<WebhookStatus>>(statusKey(accountId));
    return { accountId, checkedAt: null, address: null, error: null, lastMessage: null, ...saved };
  }
}
