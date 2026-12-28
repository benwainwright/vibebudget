import { required } from '@budget/core';
import type { Automation } from '#src/automation/automation.ts';
import type { ImportedTransaction } from '#src/repository/shared.ts';
import { asPending } from '#src/repository/pending.ts';
import type { Repository } from '#src/repository/repository.ts';
import { incomeIn, incomeResult } from './income.ts';
import { potMoves } from './pot-moves.ts';
import type { SyncResult } from './types.ts';

interface RecordInput {
  accountId: string;
  payment: ImportedTransaction;
  settled: boolean;
}

export class WebhookPayments {
  public constructor(
    private readonly repository: Repository,
    private readonly automation: Automation,
  ) {}

  public async record({ accountId, payment, settled }: RecordInput): Promise<SyncResult | null> {
    const categorised = await this.categorise(accountId, payment);
    if (!categorised) {
      return null;
    }
    const booked = [settled ? categorised : asPending(categorised)];
    const added = new Set(await this.repository.imports.importNew(accountId, booked));
    return { accountId, imported: added.size, ...incomeResult(await incomeIn({ repository: this.repository, booked, added })) };
  }

  private async categorise(accountId: string, payment: ImportedTransaction): Promise<ImportedTransaction | undefined> {
    if (payment.potTransfer !== true) {
      const [automated] = await this.automation.forImport(accountId, [payment]);
      return automated;
    }
    const potAccounts = await this.repository.pots.potAccounts(accountId);
    const pot = potAccounts.get(required(payment.potId));
    const pots = new Map(pot ? [[pot.potId, { accountId: pot.id, name: pot.name }]] : []);
    return potMoves({ fetched: [payment], pots })[0];
  }
}
