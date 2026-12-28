import { required, MS_PER_DAY, sum, type Minor, hasText, valueIfKnown } from '@budget/core';
import type { Automation } from '#src/automation/automation.ts';
import type { PotPayments } from '#src/monzo/pot-payments.ts';
import type { ImportedTransaction, LinkedAccount, PotAccountRow } from '#src/repository/shared.ts';
import { asPending, type PendingPayment } from '#src/repository/pending.ts';
import type { Repository } from '#src/repository/repository.ts';
import type { LinkedMonzo } from './linked-monzo.ts';
import { pendingIn, POT_HISTORY_DAYS, quickSyncFrom } from './look-back.ts';

const POT_BANK_ACCOUNTS_KEY = 'potBankAccounts';

type PotAccountRows = ReadonlyMap<string, PotAccountRow>;

interface PotOutcome {
  imported: number;
  owed: Minor;
}

export interface PotPaymentsRequest {
  account: LinkedAccount;
  pots: PotAccountRows;
  waiting: readonly PendingPayment[];
  quick: boolean;
}

interface PotPaymentsImportParts {
  repository: Repository;
  linked: LinkedMonzo;
  automation: Automation;
  now: () => Date;
}

interface ReadInput {
  potPaymentsRequest: PotPaymentsRequest;
  pot: PotAccountRow;
  potAccountId: string;
}

interface RecordInput {
  pot: PotAccountRow;
  payments: PotPayments;
  known: readonly PendingPayment[];
  since: string;
}

export class PotPaymentsImport {
  private readonly repository: Repository;
  private readonly linked: LinkedMonzo;
  private readonly automation: Automation;
  private readonly now: () => Date;

  public constructor({ repository, linked, automation, now }: PotPaymentsImportParts) {
    this.repository = repository;
    this.linked = linked;
    this.automation = automation;
    this.now = now;
  }

  public async rememberBankAccounts(fetched: readonly ImportedTransaction[]): Promise<void> {
    const known = await this.bankAccounts();
    const found = Object.fromEntries(
      fetched.flatMap(({ potId, potAccountId }) =>
        hasText(potId) && hasText(potAccountId) && valueIfKnown(known, potId) !== potAccountId ? [[potId, potAccountId]] : [],
      ),
    );
    if (Object.keys(found).length > 0) {
      await this.repository.settings.setSetting(POT_BANK_ACCOUNTS_KEY, { ...known, ...found });
    }
  }

  public async import(request: PotPaymentsRequest): Promise<{ imported: number; owed: Map<string, Minor> }> {
    const bankAccounts = await this.bankAccounts();
    const read = [...request.pots].flatMap(([, pot]) => {
      const potAccountId = bankAccounts[pot.potId];
      return hasText(potAccountId) ? [this.read({ potPaymentsRequest: request, pot, potAccountId })] : [];
    });
    const owed = new Map<string, Minor>();
    let imported = 0;
    const answers = await Promise.all(read);
    for (const { pot, payments, since } of answers) {
      if (!payments) {
        continue;
      }
      const outcome = await this.record({ pot, payments, known: pendingIn(request.waiting, pot.id), since });
      imported += outcome.imported;
      owed.set(pot.potId, outcome.owed);
    }
    return { imported, owed };
  }

  private async bankAccounts(): Promise<Partial<Record<string, string>>> {
    return (await this.repository.settings.getSetting<Record<string, string>>(POT_BANK_ACCOUNTS_KEY)) ?? {};
  }

  private async read({ potPaymentsRequest: { account, waiting, quick }, pot, potAccountId }: ReadInput) {
    const oldest = this.now().getTime() - POT_HISTORY_DAYS * MS_PER_DAY;
    const from = quick ? Date.parse(quickSyncFrom(required(account.lastSyncedAt), pendingIn(waiting, pot.id))) : 0;
    const since = new Date(Math.max(oldest, Date.parse(pot.createdAt), from)).toISOString();
    const monzo = this.linked.require();
    const payments = await this.linked.ask(account.bankLinkId, () =>
      monzo.potPayments({ pot: { id: pot.potId, potAccountId }, since, linkId: account.bankLinkId }),
    );
    return { pot, payments, since };
  }

  private async record({ pot, payments: { settled, pending }, known, since }: RecordInput): Promise<PotOutcome> {
    const booked = await this.automation.forImport(pot.id, settled);
    const arriving = await this.automation.forImport(pot.id, pending);
    const listed = [...booked, ...arriving.map((payment) => asPending(payment))];
    await this.repository.pending.dropUnlisted({ since, known, listed });
    const added = await this.repository.imports.importSpending(pot.id, listed);
    const pendingIds = pending.map((payment) => payment.importId);
    const inLedger = await this.repository.imports.knownImports(pot.id, pendingIds);
    const leftOut = pending.filter((payment) => !inLedger.has(payment.importId));
    return { imported: added.length, owed: sum(leftOut.map((payment) => payment.amount)) };
  }
}
