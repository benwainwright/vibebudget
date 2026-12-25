import { toIsoDate, TRANSFER_CATEGORY_ID, type Minor } from '@budget/core';
import type { ImportedTransaction, LinkedAccount, Repository } from '../repository/index.ts';
import type { PotAccount } from './pot-moves.ts';
import type { BankPot } from './types.ts';

/** The pots whose opening balance has been moved into their accounts. */
const POT_OPENINGS_KEY = 'potOpenings';

/** The import id, in the account a pot belongs to, of what was in the pot before its history in the app began. */
export const potOpeningId = (potId: string): string => `pot-opening:${potId}`;

/** The app's accounts that hold each of a bank account's pots. */
export class PotAccounts {
  constructor(
    private readonly repository: Repository,
    private readonly now: () => Date,
  ) {}

  /**
   * Makes or updates the account that holds each of an account's pots. A pot
   * the bank has deleted only gets one if money moved through it lately.
   * Returns them by pot id.
   */
  async save(
    { id, bankLinkId }: LinkedAccount,
    pots: readonly BankPot[],
    fetched: readonly ImportedTransaction[],
  ): Promise<Map<string, PotAccount>> {
    if (pots.length === 0) return new Map();
    const { currency } = await this.repository.accounts.getAccount(id);
    const known = await this.repository.pots.potAccounts(id);
    const used = new Set(fetched.map((transaction) => transaction.potId));
    const saved = new Map<string, PotAccount>();
    for (const pot of pots.filter((candidate) => !candidate.deleted || used.has(candidate.id) || known.has(candidate.id))) {
      const accountId = await this.repository.pots.savePotAccount({ id, bankLinkId, currency }, pot);
      saved.set(pot.id, { accountId, name: pot.name });
    }
    return saved;
  }

  /**
   * Moves into each pot's account what was in the pot before its history in
   * the app began, from the account it belongs to: once, when the pot is new
   * to the app. Returns how much moved.
   */
  async open(accountId: string, pots: readonly BankPot[], potAccounts: ReadonlyMap<string, PotAccount>): Promise<Minor> {
    const opened = (await this.repository.settings.getSetting<string[]>(POT_OPENINGS_KEY)) ?? [];
    const fresh = pots.filter((pot) => potAccounts.has(pot.id) && !opened.includes(pot.id));
    if (fresh.length === 0) return 0;
    const accounts = await this.repository.accounts.listAccounts();
    const balances = new Map(accounts.map((account) => [account.id, account.balance]));
    const date = await this.repository.accounts.firstDate(accountId, toIsoDate(this.now()));
    let total = 0;
    for (const pot of fresh) {
      const potAccountId = (potAccounts.get(pot.id) as PotAccount).accountId;
      const opening = pot.balance - (balances.get(potAccountId) as Minor);
      if (opening !== 0) await this.repository.imports.importNew(accountId, [openingMove(pot.id, potAccountId, opening, date)]);
      total += opening;
    }
    await this.repository.settings.setSetting(POT_OPENINGS_KEY, [...opened, ...fresh.map((pot) => pot.id)]);
    return total;
  }
}

const openingMove = (potId: string, potAccountId: string, amount: Minor, date: string): ImportedTransaction => ({
  importId: potOpeningId(potId),
  date,
  amount: -amount,
  payee: 'Starting balance',
  memo: '',
  categoryId: TRANSFER_CATEGORY_ID,
  transferAccountId: potAccountId,
});
