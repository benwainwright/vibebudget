import type { Automation } from '../automation/index.ts';
import type { ImportedTransaction, Repository } from '../repository/index.ts';
import { incomeIn, incomeResult } from './income.ts';
import { potMoves } from './pot-moves.ts';
import type { SyncResult } from './types.ts';

interface RecordInput {
  accountId: string;
  payment: ImportedTransaction;
  settled: boolean;
}

export class WebhookPayments {
  constructor(
    private readonly repository: Repository,
    private readonly automation: Automation,
  ) {}

  private async categorise(accountId: string, payment: ImportedTransaction): Promise<ImportedTransaction | undefined> {
    if (!payment.potTransfer) return (await this.automation.forImport(accountId, [payment]))[0];
    const pot = (await this.repository.pots.potAccounts(accountId)).get(payment.potId as string);
    const pots = new Map(pot ? [[pot.potId, { accountId: pot.id, name: pot.name }]] : []);
    return potMoves({ fetched: [payment], pots })[0];
  }

  async record({ accountId, payment, settled }: RecordInput): Promise<SyncResult | null> {
    const categorised = await this.categorise(accountId, payment);
    if (!categorised) return null;
    if (!settled) {
      await this.repository.pending.savePending(accountId, categorised);
      return { accountId, imported: 0 };
    }
    const choice = (await this.repository.pending.pendingChoices(accountId)).get(payment.importId);
    const booked = [{ ...categorised, ...choice }];
    const added = new Set(await this.repository.imports.importNew(accountId, booked));
    await this.repository.pending.removePending(accountId, payment.importId);
    return { accountId, imported: added.size, ...incomeResult(await incomeIn({ repository: this.repository, booked, added })) };
  }
}
