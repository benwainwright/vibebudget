import { ApprovalPendingError } from '#src/errors.ts';
import type { BankLink } from '#src/repository/shared.ts';
import type { Repository } from '#src/repository/repository.ts';
import type { LinkedMonzo } from './linked-monzo.ts';

interface LinkingParts {
  repository: Repository;
  linked: LinkedMonzo;
  now: () => Date;
}

export class Linking {
  private readonly repository: Repository;
  private readonly linked: LinkedMonzo;
  private readonly now: () => Date;

  public constructor({ repository, linked, now }: LinkingParts) {
    this.repository = repository;
    this.linked = linked;
    this.now = now;
  }

  public async start(redirectOrigin: string): Promise<{ link: string }> {
    const reference = crypto.randomUUID();
    const redirectUrl = new URL('/bank/callback', redirectOrigin).href;
    const { url, ...started } = this.linked
      .require()
      .startLink({ reference, redirectUrl, now: this.now() });
    await this.repository.bankLinks.createBankLink({
      id: reference,
      status: 'pending',
      ...started,
    });
    return { link: url };
  }

  public async complete(reference: string, code?: string): Promise<{ accountIds: string[] }> {
    const link = await this.repository.bankLinks.getBankLink(reference);
    const completed = await this.askMonzo(link, code);
    const accountIds: string[] = [];
    for (const account of completed.accounts) {
      accountIds.push(
        await this.repository.bankLinks.createLinkedAccount({ ...account, bankLinkId: link.id }),
      );
    }
    await this.repository.bankLinks.updateBankLink(reference, {
      status: 'linked',
      externalId: completed.externalId,
    });
    return { accountIds };
  }

  private async askMonzo({ id, externalId }: BankLink, code: string | undefined) {
    const monzo = this.linked.require();
    try {
      return await monzo.completeLink({ reference: id, externalId, code });
    } catch (error) {
      if (!(error instanceof ApprovalPendingError)) {
        await this.repository.bankLinks.updateBankLink(id, { status: 'failed' });
      }
      throw error;
    }
  }
}
