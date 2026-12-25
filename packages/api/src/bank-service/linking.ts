import { ApprovalPendingError } from '../errors.ts';
import type { BankLink, Repository } from '../repository/index.ts';
import type { LinkedMonzo } from './linked-monzo.ts';

/** Links Monzo accounts, through its sign-in page. */
export class Linking {
  constructor(
    private readonly repository: Repository,
    private readonly linked: LinkedMonzo,
    private readonly now: () => Date,
  ) {}

  /** Starts linking Monzo. Returns the address of its sign-in page to send the user to. */
  async start(redirectOrigin: string): Promise<{ link: string }> {
    const reference = crypto.randomUUID();
    const redirectUrl = new URL('/bank/callback', redirectOrigin).toString();
    const { url, ...started } = this.linked.require().startLink({ reference, redirectUrl, now: this.now() });
    await this.repository.bankLinks.createBankLink({ id: reference, status: 'pending', ...started });
    return { link: url };
  }

  /** Creates (or re-links) an account for every one the user shared, once Monzo redirects back to us. */
  async complete(reference: string, code?: string): Promise<{ accountIds: string[] }> {
    const link = await this.repository.bankLinks.getBankLink(reference);
    const completed = await this.askMonzo(link, code);
    const accountIds: string[] = [];
    for (const account of completed.accounts) {
      accountIds.push(await this.repository.bankLinks.createLinkedAccount({ ...account, bankLinkId: link.id }));
    }
    await this.repository.bankLinks.updateBankLink(reference, { status: 'linked', externalId: completed.externalId });
    return { accountIds };
  }

  private async askMonzo({ id, externalId }: BankLink, code: string | undefined) {
    const monzo = this.linked.require();
    try {
      return await monzo.completeLink({ reference: id, externalId, code });
    } catch (error) {
      // Waiting for approval in the Monzo app isn't a failure: the user retries.
      if (!(error instanceof ApprovalPendingError)) await this.repository.bankLinks.updateBankLink(id, { status: 'failed' });
      throw error;
    }
  }
}
