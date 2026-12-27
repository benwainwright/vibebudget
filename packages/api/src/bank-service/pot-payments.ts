import {
  required,
  MS_PER_DAY,
  sum,
  type IsoDate,
  type Minor,
  hasText,
  valueIfKnown,
} from '@budget/core';
import type { Automation } from '#src/automation/automation.ts';
import type { PotPayments } from '#src/monzo/pot-payments.ts';
import type { ImportedTransaction, LinkedAccount, PotAccountRow } from '#src/repository/shared.ts';
import type { Repository } from '#src/repository/repository.ts';
import type { LinkedMonzo } from './linked-monzo.ts';
import { POT_HISTORY_DAYS, quickSyncFrom } from './look-back.ts';

const POT_BANK_ACCOUNTS_KEY = 'potBankAccounts';

type PotAccountRows = ReadonlyMap<string, PotAccountRow>;

interface PotOutcome {
  imported: number;
  owed: Minor;
}

export interface PotPaymentsRequest {
  account: LinkedAccount;
  pots: PotAccountRows;
  oldestPending: ReadonlyMap<string, IsoDate>;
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
        hasText(potId) && hasText(potAccountId) && valueIfKnown(known, potId) !== potAccountId
          ? [[potId, potAccountId]]
          : [],
      ),
    );
    if (Object.keys(found).length > 0) {
      await this.repository.settings.setSetting(POT_BANK_ACCOUNTS_KEY, { ...known, ...found });
    }
  }

  public async import(
    request: PotPaymentsRequest,
  ): Promise<{ imported: number; owed: Map<string, Minor> }> {
    const bankAccounts = await this.bankAccounts();
    const read = [...request.pots].flatMap(([, pot]) => {
      const potAccountId = bankAccounts[pot.potId];
      return hasText(potAccountId)
        ? [this.read({ potPaymentsRequest: request, pot, potAccountId })]
        : [];
    });
    const owed = new Map<string, Minor>();
    let imported = 0;
    const answers = await Promise.all(read);
    for (const { pot, payments } of answers) {
      if (!payments) {
        continue;
      }
      const outcome = await this.record(pot, payments);
      imported += outcome.imported;
      owed.set(pot.potId, outcome.owed);
    }
    return { imported, owed };
  }

  private async bankAccounts(): Promise<Partial<Record<string, string>>> {
    return (
      (await this.repository.settings.getSetting<Record<string, string>>(POT_BANK_ACCOUNTS_KEY)) ??
      {}
    );
  }

  private async read({
    potPaymentsRequest: { account, oldestPending, quick },
    pot,
    potAccountId,
  }: ReadInput) {
    const oldest = this.now().getTime() - POT_HISTORY_DAYS * MS_PER_DAY;
    const from = quick
      ? Date.parse(quickSyncFrom(required(account.lastSyncedAt), oldestPending.get(pot.id)))
      : 0;
    const since = new Date(Math.max(oldest, Date.parse(pot.createdAt), from)).toISOString();
    const monzo = this.linked.require();
    const payments = await this.linked.ask(account.bankLinkId, () =>
      monzo.potPayments({
        pot: { id: pot.potId, potAccountId },
        since,
        linkId: account.bankLinkId,
      }),
    );
    return { pot, payments };
  }

  private async record(pot: PotAccountRow, { settled, pending }: PotPayments): Promise<PotOutcome> {
    const chosen = await this.repository.pending.pendingChoices(pot.id);
    const automated = await this.automation.forImport(pot.id, settled);
    const booked = automated.map((payment) => ({ ...payment, ...chosen.get(payment.importId) }));
    const added = await this.repository.imports.importSpending(pot.id, booked);
    await this.repository.pending.replacePending(
      pot.id,
      await this.automation.forImport(pot.id, pending),
    );
    const pendingIds = pending.map((payment) => payment.importId);
    const inLedger = await this.repository.imports.knownImports(pot.id, pendingIds);
    const waiting = pending.filter((payment) => !inLedger.has(payment.importId));
    return { imported: added.length, owed: sum(waiting.map((payment) => payment.amount)) };
  }
}
