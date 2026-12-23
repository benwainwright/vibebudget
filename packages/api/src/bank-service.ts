import { logEvent } from './log.ts';
import {
  INCOME_CATEGORY_ID,
  sum,
  toIsoDate,
  type BankProviderId,
  type Institution,
  type Minor,
  type Pot,
  TRANSFER_CATEGORY_ID,
} from '@budget/core';
import { Automation } from './automation.ts';
import { DAY_MS, type BankProvider, type WebhookChanges } from './bank-provider.ts';
import { ApprovalPendingError, BadRequestError, NotFoundError, ReconnectRequiredError } from './errors.ts';
import {
  STARTING_BALANCE_ID,
  type ImportedTransaction,
  type LinkedAccount,
  type PotAccountRow,
  type Repository,
} from './repository/index.ts';

/**
 * Re-fetch this far before the last sync to catch transactions that booked
 * late. Banks date a card payment when it was made, but only send it once it
 * settles, which can take a couple of weeks (hotels, car hire); anything
 * already imported is skipped, so a long look-back costs nothing but time.
 */
export const OVERLAP_DAYS = 35;
/**
 * How far a quick sync goes back before the last one, unless a payment that
 * was pending then is older. Longer than POT_PAYMENT_DAYS, so a bill and the
 * move out of the pot that paid it are both listed.
 */
export const QUICK_OVERLAP_DAYS = 5;
/** Monzo only shares the last 90 days once an account has been linked for five minutes. */
export const POT_HISTORY_DAYS = 89;
/** How far apart a bill paid from a pot and the move out of the pot that paid it can be. */
const POT_PAYMENT_DAYS = 3;
/** The pots whose opening balance has been moved into their accounts. */
const POT_OPENINGS_KEY = 'potOpenings';
/** The accounts the bank keeps pots' own payments in, by pot id, learnt from moves in and out of the pots. */
const POT_BANK_ACCOUNTS_KEY = 'potBankAccounts';
const daysBetween = (a: string, b: string) => Math.abs(new Date(a).getTime() - new Date(b).getTime()) / DAY_MS;
/** The import id, in the account a pot belongs to, of what was in the pot before its history in the app began. */
export const potOpeningId = (potId: string) => `pot-opening:${potId}`;
/** The import id the app gives the move out of a pot that paid a bill, when the bank doesn't list one. */
const FROM_POT = ':from-pot';
const fromPotId = (billId: string) => `${billId}${FROM_POT}`;

/** The day `days` before a date or time. */
const before = (time: string, days: number) => toIsoDate(new Date(new Date(time).getTime() - days * DAY_MS));

export interface SyncOptions {
  /**
   * Looks back over the last few weeks for transactions the bank listed late.
   * Otherwise it's quick: only what's new, and what was pending. An account's
   * first sync, one that finds a new pot, and any with a bank that can list
   * payments late always go back.
   */
  full?: boolean;
}

/** Money that came in, as a sync found it. */
export interface IncomeArrived {
  date: string;
  payee: string;
  amount: number;
}

export interface SyncResult {
  accountId: string;
  imported: number;
  /** The new transactions that are income: categorised as income, or matched to your salary. Left out when none. */
  income?: IncomeArrived[];
  error?: string;
}

/**
 * Links bank accounts through an open-banking provider (Monzo, Enable Banking
 * or GoCardless) and imports their transactions. Each link remembers which
 * provider made it, so accounts keep syncing if you switch providers later.
 */
export class BankService {
  private readonly providers: Map<BankProviderId, BankProvider>;
  private readonly automation: Automation;

  constructor(
    private readonly repository: Repository,
    providers: readonly BankProvider[],
    private readonly now: () => Date = () => new Date(),
  ) {
    this.providers = new Map(providers.map((provider) => [provider.id, provider]));
    this.automation = new Automation(repository);
  }

  /** The configured providers, the default first. */
  get providerIds(): BankProviderId[] {
    return [...this.providers.keys()];
  }

  get enabled(): boolean {
    return this.providers.size > 0;
  }

  private provider(id?: BankProviderId): BankProvider {
    const provider = id ? this.providers.get(id) : this.providers.values().next().value;
    if (!provider) {
      throw new BadRequestError(
        id
          ? `Bank syncing through ${id} is not set up.`
          : 'Bank syncing is not set up. Set MONZO_CLIENT_ID and MONZO_CLIENT_SECRET (or the Enable Banking or GoCardless equivalents) to enable it.',
      );
    }
    return provider;
  }

  async institutions(country: string, providerId?: BankProviderId): Promise<Institution[]> {
    const institutions = await this.provider(providerId).institutions(country);
    return institutions.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Starts linking a bank. Returns the bank's consent page URL to send the user to. */
  async startLink(institutionId: string, redirectOrigin: string, providerId?: BankProviderId): Promise<{ link: string }> {
    const provider = this.provider(providerId);
    const reference = crypto.randomUUID();
    const started = await provider.startLink({
      institutionId,
      reference,
      redirectUrl: new URL('/bank/callback', redirectOrigin).toString(),
      now: this.now(),
    });
    await this.repository.createBankLink({
      id: reference,
      provider: provider.id,
      requisitionId: started.externalId,
      institutionId,
      institutionName: started.institutionName,
      status: 'pending',
      historyDays: started.historyDays,
      accessExpiresAt: started.accessExpiresAt,
    });
    return { link: started.url };
  }

  /**
   * Called when the bank redirects back to us. Creates (or re-links) an
   * account for every bank account the user shared, and imports its history.
   */
  async completeLink(reference: string, code?: string): Promise<{ accountIds: string[] }> {
    const link = await this.repository.getBankLink(reference);
    const provider = this.provider(link.provider);
    let completed;
    try {
      completed = await provider.completeLink({
        reference,
        externalId: link.requisitionId,
        institutionName: link.institutionName,
        code,
      });
    } catch (error) {
      // Waiting for approval in the banking app isn't a failure: the user retries.
      if (!(error instanceof ApprovalPendingError)) await this.repository.updateBankLink(reference, { status: 'failed' });
      throw error;
    }
    const accountIds: string[] = [];
    for (const account of completed.accounts) {
      accountIds.push(await this.repository.createLinkedAccount({ ...account, bankLinkId: link.id }));
    }
    await this.repository.updateBankLink(reference, { status: 'linked', requisitionId: completed.externalId });
    for (const accountId of accountIds) {
      await this.syncAccount(accountId);
    }
    return { accountIds };
  }

  /** Imports new transactions for one linked account, and its pots' if its bank has them. */
  async syncAccount(accountId: string, { full = false }: SyncOptions = {}): Promise<SyncResult> {
    const account = (await this.repository.linkedAccounts()).find((candidate) => candidate.id === accountId);
    if (!account) throw new NotFoundError('Linked account', accountId);
    const provider = this.provider(account.provider);

    const firstSync = account.lastSyncedAt === null;
    const pots = provider.allPots
      ? await this.whileLinked(account.bankLinkId, () =>
          (provider.allPots as NonNullable<typeof provider.allPots>)(account.externalId, account.bankLinkId),
        )
      : [];
    const known = await this.repository.potAccounts(accountId);
    // A pot new to the app brings in as much of its history as the bank still shares.
    const newPot = pots.some((pot) => !pot.deleted && !known.has(pot.id));
    const quick = !full && !firstSync && !newPot && provider.listsAtOnce === true;
    const waiting = await this.oldestPending();
    let dateFrom: string | undefined;
    if (account.lastSyncedAt !== null) {
      dateFrom = quick ? this.quickFrom(account.lastSyncedAt, waiting.get(accountId)) : before(account.lastSyncedAt, OVERLAP_DAYS);
      if (newPot) dateFrom = [dateFrom, before(this.now().toISOString(), POT_HISTORY_DAYS)].sort()[0] as string;
    }
    // The balance is kept so the app can show when its own and the bank's disagree.
    const {
      transactions: fetched,
      pending,
      balance,
    } = await this.whileLinked(account.bankLinkId, () => provider.read(account.externalId, dateFrom, account.bankLinkId));
    const potAccounts = await this.savePotAccounts(accountId, account.bankLinkId, pots, fetched);
    // A bill whose move out of the pot the app already added doesn't take a move the bank lists.
    const covered = await this.repository.knownImports(
      accountId,
      fetched.filter((transaction) => transaction.potId && !transaction.potTransfer).map((bill) => fromPotId(bill.importId)),
    );
    // The move that paid a bill from the first few days listed may be from before them, so those bills don't get one made.
    const billsFrom = quick ? before(dateFrom as string, -POT_PAYMENT_DAYS) : '';
    const moves = this.potMoves(fetched, potAccounts, new Map(pots.map((pot) => [pot.id, pot.name])), covered, billsFrom);
    // Rules and recurring transactions first, then the category last used for the payee.
    const booked = [
      ...(await this.automation.forImport(
        accountId,
        fetched.filter((transaction) => !transaction.potTransfer),
      )),
      ...moves,
    ];

    if (firstSync) {
      // Record what was in the account before the imported history began, so
      // the balance matches the bank and that money becomes Ready to Assign.
      const opening = balance === null ? 0 : balance - sum(booked.map((transaction) => transaction.amount));
      if (opening !== 0) {
        const earliest = booked.map((transaction) => transaction.date).sort()[0] ?? toIsoDate(this.now());
        booked.push({
          importId: STARTING_BALANCE_ID,
          date: earliest,
          amount: opening,
          payee: 'Starting balance',
          memo: '',
          categoryId: INCOME_CATEGORY_ID,
          recurringId: null,
        });
      }
    }

    // A category chosen while a payment was pending goes with it when it settles.
    const chosen = await this.repository.pendingChoices(accountId);
    for (const [index, transaction] of booked.entries()) {
      const choice = chosen.get(transaction.importId);
      if (choice) booked[index] = { ...transaction, ...choice };
    }
    const added = new Set(await this.repository.importNew(accountId, booked));
    if (dateFrom) await this.logDifferences(accountId, dateFrom, booked, balance);
    let alreadyBooked = 0;
    if (pending) {
      // The bank's balance has pending payments added back, as they aren't in
      // the ledger until they settle. One that is already, settled by hand or
      // filled in from an export, mustn't be counted twice.
      const inLedger = await this.repository.knownImports(
        accountId,
        pending.filter((payment) => payment.amount < 0).map((payment) => payment.importId),
      );
      alreadyBooked = sum(pending.filter((payment) => inLedger.has(payment.importId)).map((payment) => payment.amount));
      // Rules, scheduled transactions and payee memory apply to them as they will once they settle.
      await this.repository.replacePending(accountId, await this.automation.forImport(accountId, pending));
    }
    await this.rememberPotBankAccounts(fetched);
    const potPayments = await this.importPotPayments(account, known, waiting, quick);
    const openings = await this.openPots(accountId, pots, potAccounts);
    // A new account's starting balance counted the money in its pots, which their opening moves have taken out.
    if (firstSync && openings !== 0) await this.repository.adjustStartingBalance(accountId, openings, toIsoDate(this.now()));
    // Banks with retired payees (Monzo) always report a balance.
    if (!firstSync && provider.retiredPayee) await this.removeRetired(account, provider.retiredPayee, balance as Minor);
    await this.repository.markSynced(accountId, this.now().toISOString(), balance === null ? null : balance + alreadyBooked);
    for (const pot of pots) {
      // Its pending payments are added back, as the account's are.
      const owed = potPayments.owed.get(pot.id) ?? 0;
      await this.repository.markSynced(potAccounts.get(pot.id) as string, this.now().toISOString(), pot.balance - owed);
    }
    // A first sync brings in history, not new income.
    const income = firstSync ? [] : await this.incomeIn(booked, added);
    return { accountId, imported: added.size + potPayments.imported, ...(income.length > 0 ? { income } : {}) };
  }

  /** The day of the oldest payment each account is waiting for the bank to settle. */
  private async oldestPending(): Promise<Map<string, string>> {
    // Newest first, so the oldest is the one left.
    return new Map((await this.repository.listPending()).map((payment) => [payment.accountId, payment.date]));
  }

  /** Where a quick sync starts, to list what's new and settle what was pending. */
  private quickFrom(lastSyncedAt: string, oldestPending: string | undefined): string {
    const usual = before(lastSyncedAt, QUICK_OVERLAP_DAYS);
    // A day early, as the app dates payments by UK time and the bank is asked in UTC.
    return oldestPending === undefined ? usual : ([usual, before(oldestPending, 1)].sort()[0] as string);
  }

  /** Keeps the accounts the bank has behind each pot, as moves too old to be listed again say which they are. */
  private async rememberPotBankAccounts(fetched: readonly ImportedTransaction[]): Promise<void> {
    const known = (await this.repository.getSetting<Record<string, string>>(POT_BANK_ACCOUNTS_KEY)) ?? {};
    const found = Object.fromEntries(
      fetched.flatMap(({ potId, potAccountId }) =>
        potAccountId && known[potId as string] !== potAccountId ? [[potId as string, potAccountId]] : [],
      ),
    );
    if (Object.keys(found).length > 0) await this.repository.setSetting(POT_BANK_ACCOUNTS_KEY, { ...known, ...found });
  }

  /**
   * Brings in payments made straight from an account's pots, into the pots'
   * accounts. Returns how many are new, and what each pot has pending that the
   * ledger doesn't have yet. Only payments made since the app has had the pot:
   * its opening balance already allows for the ones before, so one the app is
   * only now adding waits for the next sync.
   */
  private async importPotPayments(
    account: LinkedAccount,
    pots: ReadonlyMap<string, PotAccountRow>,
    waiting: ReadonlyMap<string, string>,
    quick: boolean,
  ): Promise<{ imported: number; owed: Map<string, Minor> }> {
    const provider = this.provider(account.provider);
    const owed = new Map<string, Minor>();
    let imported = 0;
    if (!provider.potPayments) return { imported, owed };
    const bankAccounts = (await this.repository.getSetting<Record<string, string>>(POT_BANK_ACCOUNTS_KEY)) ?? {};
    const oldest = this.now().getTime() - POT_HISTORY_DAYS * DAY_MS;
    const read = [...pots.values()]
      .filter((pot) => bankAccounts[pot.potId])
      .map(async (pot) => {
        const from = quick ? Date.parse(this.quickFrom(account.lastSyncedAt as string, waiting.get(pot.id))) : 0;
        const since = new Date(Math.max(oldest, Date.parse(pot.createdAt), from)).toISOString();
        const potAccountId = bankAccounts[pot.potId] as string;
        const payments = await this.whileLinked(account.bankLinkId, () =>
          (provider.potPayments as NonNullable<typeof provider.potPayments>)({ id: pot.potId, potAccountId }, since, account.bankLinkId),
        );
        return { pot, payments };
      });
    // The bank is asked about every pot at once; what they've paid is then recorded one at a time.
    for (const { pot, payments } of await Promise.all(read)) {
      if (!payments) continue;
      const chosen = await this.repository.pendingChoices(pot.id);
      const settled = (await this.automation.forImport(pot.id, payments.settled)).map((payment) => ({
        ...payment,
        ...chosen.get(payment.importId),
      }));
      imported += (await this.repository.importNew(pot.id, settled, { spending: true })).length;
      await this.repository.replacePending(pot.id, await this.automation.forImport(pot.id, payments.pending));
      const inLedger = await this.repository.knownImports(
        pot.id,
        payments.pending.map((payment) => payment.importId),
      );
      owed.set(pot.potId, sum(payments.pending.filter((payment) => !inLedger.has(payment.importId)).map((payment) => payment.amount)));
    }
    return { imported, owed };
  }

  /**
   * Brings in payments made from an account's pots without a full sync, such as
   * before moving money, so what a pot has spent isn't put back into it.
   * Returns how many are new.
   */
  async syncPotPayments(accountId: string): Promise<number> {
    const { account } = await this.withPots(accountId);
    const [pots, waiting] = await Promise.all([this.repository.potAccounts(accountId), this.oldestPending()]);
    return (await this.importPotPayments(account, pots, waiting, account.lastSyncedAt !== null)).imported;
  }

  /**
   * Logs where the ledger and the bank's list differ since a date, to find
   * why their balances disagree: what's in one and not the other, or for a
   * different amount.
   */
  private async logDifferences(accountId: string, since: string, booked: readonly ImportedTransaction[], bankBalance: Minor | null) {
    const ledger = await this.repository.ledgerSince(accountId, since);
    const bank = new Map(
      booked.filter((transaction) => transaction.date >= since).map((transaction) => [transaction.importId, transaction]),
    );
    const kept = new Set(ledger.map((row) => row.importId));
    const differences = [
      ...ledger
        .filter((row) => row.importId === null || bank.get(row.importId)?.amount !== row.amount)
        .map(({ importId, date, amount, payee }) => ({
          in: 'ledger',
          importId,
          date,
          amount,
          payee,
          bank: bank.get(importId as string)?.amount ?? null,
        })),
      ...[...bank.values()]
        .filter((transaction) => !kept.has(transaction.importId))
        .map(({ importId, date, amount, payee }) => ({ in: 'bank', importId, date, amount, payee })),
    ];
    const { balance } = await this.repository.getAccount(accountId);
    logEvent('sync', 'Ledger and bank since', { accountId, since, balance, bankBalance, differences });
  }

  /**
   * Makes or updates the account that holds each of an account's pots. A pot
   * the bank has deleted only gets one if money moved through it lately.
   * Returns their ids by pot id.
   */
  private async savePotAccounts(
    accountId: string,
    linkId: string,
    pots: readonly (Pot & { deleted: boolean })[],
    fetched: readonly ImportedTransaction[],
  ): Promise<Map<string, string>> {
    if (pots.length === 0) return new Map();
    const { currency } = await this.repository.getAccount(accountId);
    const used = new Set(fetched.map((transaction) => transaction.potId));
    const known = await this.repository.potAccounts(accountId);
    const ids = new Map<string, string>();
    for (const pot of pots) {
      if (pot.deleted && !used.has(pot.id) && !known.has(pot.id)) continue;
      ids.set(pot.id, await this.repository.savePotAccount({ id: accountId, bankLinkId: linkId, currency }, pot));
    }
    return ids;
  }

  /**
   * Money moved between the account and its pots, as transfers to and from
   * each pot's account. A bill paid from a pot comes out of the account, so
   * the money first moves there from the pot: when the bank doesn't list that
   * move, the app adds it.
   */
  private potMoves(
    fetched: readonly ImportedTransaction[],
    potAccounts: ReadonlyMap<string, string>,
    names: ReadonlyMap<string, string>,
    covered: ReadonlySet<string> = new Set(),
    billsFrom = '',
  ): ImportedTransaction[] {
    const transfer = (transaction: ImportedTransaction): ImportedTransaction => {
      const { potTransfer: _, potAccountId: __, ...rest } = transaction;
      const potId = transaction.potId as string;
      return {
        ...rest,
        payee: names.get(potId) as string,
        categoryId: TRANSFER_CATEGORY_ID,
        transferAccountId: potAccounts.get(potId) as string,
        recurringId: null,
      };
    };
    const moves = fetched.filter((transaction) => transaction.potTransfer && potAccounts.has(transaction.potId as string));
    const unmatched = [...moves];
    const fromPots: ImportedTransaction[] = [];
    const bills = fetched.filter(
      (transaction) =>
        !transaction.potTransfer && potAccounts.has(transaction.potId as string) && !covered.has(fromPotId(transaction.importId)),
    );
    for (const bill of bills) {
      const move = unmatched.find(
        (candidate) =>
          candidate.potId === bill.potId && candidate.amount === -bill.amount && daysBetween(candidate.date, bill.date) <= POT_PAYMENT_DAYS,
      );
      if (move) unmatched.splice(unmatched.indexOf(move), 1);
      else if (bill.date >= billsFrom)
        fromPots.push({
          importId: fromPotId(bill.importId),
          date: bill.date,
          amount: -bill.amount,
          payee: '',
          memo: '',
          potId: bill.potId,
        });
    }
    return [...moves, ...fromPots].map(transfer);
  }

  /**
   * Moves into each pot's account what was in the pot before its history in
   * the app began, from the account it belongs to: once, when the pot is new
   * to the app. Returns how much moved.
   */
  private async openPots(
    accountId: string,
    pots: readonly (Pot & { deleted: boolean })[],
    potAccounts: ReadonlyMap<string, string>,
  ): Promise<Minor> {
    const opened = new Set((await this.repository.getSetting<string[]>(POT_OPENINGS_KEY)) ?? []);
    const fresh = pots.filter((pot) => potAccounts.has(pot.id) && !opened.has(pot.id));
    if (fresh.length === 0) return 0;
    const accounts = new Map((await this.repository.listAccounts()).map((candidate) => [candidate.id, candidate]));
    const date = await this.repository.firstDate(accountId, toIsoDate(this.now()));
    let total = 0;
    for (const pot of fresh) {
      const potAccountId = potAccounts.get(pot.id) as string;
      const opening = pot.balance - (accounts.get(potAccountId) as { balance: Minor }).balance;
      if (opening !== 0) {
        await this.repository.importNew(accountId, [
          {
            importId: potOpeningId(pot.id),
            date,
            amount: -opening,
            payee: 'Starting balance',
            memo: '',
            categoryId: TRANSFER_CATEGORY_ID,
            transferAccountId: potAccountId,
          },
        ]);
        total += opening;
      }
      opened.add(pot.id);
    }
    await this.repository.setSetting(POT_OPENINGS_KEY, [...opened]);
    return total;
  }

  /**
   * Removes transactions an earlier version imported that are now left out,
   * then corrects the starting balance so the account matches the bank again.
   */
  private async removeRetired(account: LinkedAccount, payee: string, bankBalance: Minor): Promise<void> {
    if ((await this.repository.deleteImportedByPayee(account.id, payee)) === 0) return;
    const { balance } = await this.repository.getAccount(account.id);
    if (bankBalance !== balance) await this.repository.adjustStartingBalance(account.id, bankBalance - balance, toIsoDate(this.now()));
  }

  /** The linked account and bank behind an account with pots. */
  private async withPots(accountId: string) {
    const account = (await this.repository.linkedAccounts()).find((candidate) => candidate.id === accountId);
    const provider = account ? this.providers.get(account.provider) : undefined;
    if (!account || !provider?.pots || !provider.movePot || !provider.mainBalance) {
      throw new BadRequestError('That account has no pots the app can use.');
    }
    return {
      account,
      pots: provider.pots.bind(provider),
      movePot: provider.movePot.bind(provider),
      mainBalance: provider.mainBalance.bind(provider),
    };
  }

  /** Linked accounts whose bank has pots. */
  async potAccountIds(): Promise<string[]> {
    return (await this.repository.linkedAccounts())
      .filter((account) => this.providers.get(account.provider)?.pots)
      .map((account) => account.id);
  }

  /** Linked accounts with pots of their own: the bank says when anything else is paid, but not when a pot pays by card. */
  async accountsWithPots(): Promise<LinkedAccount[]> {
    const linked = (await this.repository.linkedAccounts()).filter((account) => this.providers.get(account.provider)?.pots);
    const pots = await Promise.all(linked.map((account) => this.repository.potAccounts(account.id)));
    return linked.filter((_, index) => (pots[index] as Map<string, PotAccountRow>).size > 0);
  }

  /**
   * What accounts and their pots hold now, to compare with last time. Only
   * asks the bank: nothing is read from the database once the bank's access
   * is known.
   */
  async glance(accounts: readonly LinkedAccount[]): Promise<string> {
    const held = await Promise.all(
      accounts.map(async ({ provider: id, externalId, bankLinkId }) => {
        const provider = this.provider(id) as Required<BankProvider>;
        return Promise.all([provider.mainBalance(externalId, bankLinkId), provider.pots(externalId, bankLinkId)]);
      }),
    );
    return JSON.stringify(held);
  }

  async pots(accountId: string): Promise<Pot[]> {
    const { account, pots } = await this.withPots(accountId);
    return this.whileLinked(account.bankLinkId, () => pots(account.externalId, account.bankLinkId));
  }

  /** What is in an account with pots outside them, available to spend. */
  async mainBalance(accountId: string): Promise<Minor> {
    const { account, mainBalance } = await this.withPots(accountId);
    return this.whileLinked(account.bankLinkId, () => mainBalance(account.externalId, account.bankLinkId));
  }

  /** Moves money into a pot (a positive amount) or out of it (negative). */
  async movePot(accountId: string, potId: string, amount: Minor, dedupeId: string): Promise<void> {
    const { account, movePot } = await this.withPots(accountId);
    await this.whileLinked(account.bankLinkId, () => movePot(account.externalId, account.bankLinkId, potId, amount, dedupeId));
  }

  /** Runs a provider call, marking the link expired if the provider says access has lapsed. */
  private async whileLinked<T>(linkId: string, call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof ReconnectRequiredError) await this.repository.updateBankLink(linkId, { status: 'expired' });
      throw error;
    }
  }

  /** Syncs the linked account a bank knows as `externalId`, or does nothing when there's no such account. */
  /**
   * Records one transaction the bank sent with a webhook, categorised as a
   * sync would: as pending until it settles, then in the ledger, taking the
   * category chosen while it was pending. Recording it again changes nothing.
   */
  async recordFromBank(accountId: string, payment: ImportedTransaction, settled: boolean): Promise<SyncResult | null> {
    let categorised: ImportedTransaction;
    if (payment.potTransfer) {
      // A move to or from a pot is a transfer to or from its account; a pot the app doesn't have yet waits for the next sync.
      const pot = (await this.repository.potAccounts(accountId)).get(payment.potId as string);
      if (!pot) return null;
      [categorised] = this.potMoves([payment], new Map([[pot.potId, pot.id]]), new Map([[pot.potId, pot.name]])) as [ImportedTransaction];
    } else {
      [categorised] = (await this.automation.forImport(accountId, [payment])) as [ImportedTransaction];
    }
    if (!settled) {
      await this.repository.savePending(accountId, categorised);
      return { accountId, imported: 0 };
    }
    const booked = { ...categorised, ...(await this.repository.pendingChoices(accountId)).get(payment.importId) };
    const added = new Set(await this.repository.importNew(accountId, [booked]));
    await this.repository.removePending(accountId, payment.importId);
    const income = await this.incomeIn([booked], added);
    return { accountId, imported: added.size, ...(income.length > 0 ? { income } : {}) };
  }

  /** The transactions just added that are income: categorised as income, or matched to your salary. */
  private async incomeIn(booked: readonly ImportedTransaction[], added: ReadonlySet<string>): Promise<IncomeArrived[]> {
    const salaries = new Set(
      (await this.repository.listRecurring()).filter((schedule) => schedule.isSalary).map((schedule) => schedule.id),
    );
    return booked
      .filter(
        (transaction) =>
          added.has(transaction.importId) &&
          transaction.amount > 0 &&
          (transaction.categoryId === INCOME_CATEGORY_ID || salaries.has(transaction.recurringId as string)),
      )
      .map(({ date, payee, amount }) => ({ date, payee, amount }));
  }

  /**
   * Asks each bank that can to send new transactions to `url` as they happen.
   * One account failing doesn't stop the rest; the daily sync catches up.
   */
  async ensureWebhooks(url: string): Promise<({ accountId: string; error?: string } & Partial<WebhookChanges>)[]> {
    const results: ({ accountId: string; error?: string } & Partial<WebhookChanges>)[] = [];
    for (const account of await this.repository.linkedAccounts()) {
      const provider = this.providers.get(account.provider);
      if (!provider?.ensureWebhook) continue;
      try {
        const changes = await this.whileLinked(account.bankLinkId, () =>
          (provider.ensureWebhook as NonNullable<typeof provider.ensureWebhook>)(account.externalId, account.bankLinkId, url),
        );
        results.push({ accountId: account.id, ...changes });
      } catch (error) {
        results.push({ accountId: account.id, error: (error as Error).message });
      }
    }
    return results;
  }

  /** Syncs every linked account, or only some. One failing account does not stop the rest. */
  async syncAll({ only, ...options }: SyncOptions & { only?: readonly string[] } = {}): Promise<SyncResult[]> {
    const results: SyncResult[] = [];
    for (const account of await this.repository.linkedAccounts()) {
      if (only && !only.includes(account.id)) continue;
      try {
        results.push(await this.syncAccount(account.id, options));
      } catch (error) {
        results.push({ accountId: account.id, imported: 0, error: (error as Error).message });
      }
    }
    return results;
  }
}
