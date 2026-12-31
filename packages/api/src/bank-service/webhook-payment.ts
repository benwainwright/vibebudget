import { requirePresent } from '@budget/core';
import type { Automation } from '#src/automation/automation.ts';
import type { ImportedTransaction } from '#src/repository/shared.ts';
import { toPending } from '#src/repository/pending.ts';
import type { Repository } from '#src/repository/repository.ts';
import { listIncomeIn, buildIncomeResult } from './income.ts';
import { listPotMoves } from './pot-moves.ts';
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
    const booked = [settled ? categorised : toPending(categorised)];
    const added = new Set(await this.repository.imports.importNew(accountId, booked));
    return { accountId, imported: added.size, ...buildIncomeResult(await listIncomeIn({ repository: this.repository, booked, added })) };
  }

  private async categorise(accountId: string, payment: ImportedTransaction): Promise<ImportedTransaction | undefined> {
    if (payment.potTransfer !== true) {
      const [automated] = await this.automation.prepareForImport(accountId, [payment]);
      return automated;
    }
    const potAccounts = await this.repository.pots.findPotAccounts(accountId);
    const pot = potAccounts.get(requirePresent(payment.potId));
    const pots = new Map(pot ? [[pot.potId, { accountId: pot.id, name: pot.name }]] : []);
    return listPotMoves({ fetched: [payment], pots })[0];
  }
}
