import { MS_PER_DAY, sum, type IsoDate, type Minor } from '@budget/core';
import type { Automation } from '../automation/index.ts';
import type { PotPayments } from '../monzo/provider.ts';
import type { ImportedTransaction, LinkedAccount, PotAccountRow, Repository } from '../repository/index.ts';
import type { LinkedMonzo } from './linked-monzo.ts';
import { POT_HISTORY_DAYS, quickSyncFrom } from './look-back.ts';

/** The accounts the bank keeps pots' own payments in, by pot id, learnt from moves in and out of the pots. */
const POT_BANK_ACCOUNTS_KEY = 'potBankAccounts';

type PotAccountRows = ReadonlyMap<string, PotAccountRow>;

/** What a pot's own payments came to. */
interface PotOutcome {
  imported: number;
  /** What it has pending that the ledger doesn't have yet. */
  owed: Minor;
}

export interface PotPaymentsRequest {
  account: LinkedAccount;
  pots: PotAccountRows;
  /** The day of the oldest payment each account is waiting for the bank to settle. */
  oldestPending: ReadonlyMap<string, IsoDate>;
  quick: boolean;
}

/** Brings in payments made straight from an account's pots, into the pots' accounts. */
export class PotPaymentsImport {
  constructor(
    private readonly repository: Repository,
    private readonly linked: LinkedMonzo,
    private readonly automation: Automation,
    private readonly now: () => Date,
  ) {}

  /** Keeps the accounts the bank has behind each pot, as moves too old to be listed again say which they are. */
  async rememberBankAccounts(fetched: readonly ImportedTransaction[]): Promise<void> {
    const known = await this.bankAccounts();
    const found = Object.fromEntries(
      fetched.flatMap(({ potId, potAccountId }) =>
        potAccountId && known[potId as string] !== potAccountId ? [[potId as string, potAccountId]] : [],
      ),
    );
    if (Object.keys(found).length > 0) await this.repository.settings.setSetting(POT_BANK_ACCOUNTS_KEY, { ...known, ...found });
  }

  private async bankAccounts(): Promise<Partial<Record<string, string>>> {
    return (await this.repository.settings.getSetting<Record<string, string>>(POT_BANK_ACCOUNTS_KEY)) ?? {};
  }

  /**
   * Returns how many payments are new, and what each pot has pending that the
   * ledger doesn't have yet. Only payments made since the app has had the pot:
   * its opening balance already allows for the ones before, so one the app is
   * only now adding waits for the next sync.
   */
  async import(request: PotPaymentsRequest): Promise<{ imported: number; owed: Map<string, Minor> }> {
    const bankAccounts = await this.bankAccounts();
    const read = [...request.pots.values()].flatMap((pot) => {
      const potAccountId = bankAccounts[pot.potId];
      return potAccountId ? [this.read(request, pot, potAccountId)] : [];
    });
    const owed = new Map<string, Minor>();
    let imported = 0;
    // The bank is asked about every pot at once; what they've paid is then recorded one at a time.
    for (const { pot, payments } of await Promise.all(read)) {
      if (!payments) continue;
      const outcome = await this.record(pot, payments);
      imported += outcome.imported;
      owed.set(pot.potId, outcome.owed);
    }
    return { imported, owed };
  }

  private async read({ account, oldestPending, quick }: PotPaymentsRequest, pot: PotAccountRow, potAccountId: string) {
    const oldest = this.now().getTime() - POT_HISTORY_DAYS * MS_PER_DAY;
    const from = quick ? Date.parse(quickSyncFrom(account.lastSyncedAt as string, oldestPending.get(pot.id))) : 0;
    const since = new Date(Math.max(oldest, Date.parse(pot.createdAt), from)).toISOString();
    const monzo = this.linked.require();
    const payments = await this.linked.ask(account.bankLinkId, () =>
      monzo.potPayments({ id: pot.potId, potAccountId }, since, account.bankLinkId),
    );
    return { pot, payments };
  }

  private async record(pot: PotAccountRow, { settled, pending }: PotPayments): Promise<PotOutcome> {
    const chosen = await this.repository.pending.pendingChoices(pot.id);
    const booked = (await this.automation.forImport(pot.id, settled)).map((payment) => ({ ...payment, ...chosen.get(payment.importId) }));
    const added = await this.repository.imports.importNew(pot.id, booked, { spending: true });
    await this.repository.pending.replacePending(pot.id, await this.automation.forImport(pot.id, pending));
    const pendingIds = pending.map((payment) => payment.importId);
    const inLedger = await this.repository.imports.knownImports(pot.id, pendingIds);
    const waiting = pending.filter((payment) => !inLedger.has(payment.importId));
    return { imported: added.length, owed: sum(waiting.map((payment) => payment.amount)) };
  }
}
