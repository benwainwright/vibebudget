import type { WebhookStatus } from '@budget/core';
import type { Repository } from '../repository/index.ts';

/** The setting keeping an account's webhook status. */
const statusKey = (accountId: string) => `webhook-status:${accountId}`;

/** How each account's webhook is doing, for the accounts page. */
export class WebhookStatuses {
  constructor(private readonly repository: Repository) {}

  async list(): Promise<WebhookStatus[]> {
    const accounts = await this.repository.bankLinks.linkedAccounts();
    return Promise.all(accounts.map((account) => this.of(account.id)));
  }

  private async of(accountId: string): Promise<WebhookStatus> {
    const saved = await this.repository.settings.getSetting<Partial<WebhookStatus>>(statusKey(accountId));
    return { accountId, checkedAt: null, address: null, error: null, lastMessage: null, ...saved };
  }

  /** Keeps what's new about an account's webhook. */
  async note(accountId: string, change: Partial<WebhookStatus>): Promise<void> {
    await this.repository.settings.setSetting(statusKey(accountId), { ...(await this.of(accountId)), ...change });
  }
}
