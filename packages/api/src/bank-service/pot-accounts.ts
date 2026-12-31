import { requirePresent, toIsoDate, TRANSFER_CATEGORY_ID, type Minor } from '@budget/core';
import type { ImportedTransaction, LinkedAccount } from '#src/repository/shared.ts';
import type { Repository } from '#src/repository/repository.ts';
import type { PotAccount } from './pot-moves.ts';
import type { BankPot } from './types.ts';

const POT_OPENINGS_KEY = 'potOpenings';

export const buildPotOpeningId = (potId: string): string => `pot-opening:${potId}`;

interface SaveInput {
  linkedAccount: LinkedAccount;
  pots: readonly BankPot[];
  fetched: readonly ImportedTransaction[];
}

interface OpenInput {
  accountId: string;
  pots: readonly BankPot[];
  potAccounts: ReadonlyMap<string, PotAccount>;
}

export class PotAccounts {
  public constructor(
    private readonly repository: Repository,
    private readonly now: () => Date,
  ) {}

  public async save({ linkedAccount: { id, bankLinkId }, pots, fetched }: SaveInput): Promise<Map<string, PotAccount>> {
    if (pots.length === 0) {
      return new Map();
    }
    const { currency } = await this.repository.accounts.getAccount(id);
    const known = await this.repository.pots.findPotAccounts(id);
    const used = new Set(fetched.map((transaction) => transaction.potId));
    const saved = new Map<string, PotAccount>();
    const wanted = pots.filter((candidate) => !candidate.deleted || used.has(candidate.id) || known.has(candidate.id));
    for (const pot of wanted) {
      const accountId = await this.repository.pots.savePotAccount({ id, bankLinkId, currency }, pot);
      saved.set(pot.id, { accountId, name: pot.name });
    }
    return saved;
  }

  public async open({ accountId, pots, potAccounts }: OpenInput): Promise<Minor> {
    const opened = (await this.repository.settings.getSetting<string[]>(POT_OPENINGS_KEY)) ?? [];
    const fresh = pots.filter((pot) => potAccounts.has(pot.id) && !opened.includes(pot.id));
    if (fresh.length === 0) {
      return 0;
    }
    const accounts = await this.repository.accounts.listAccounts();
    const balances = new Map(accounts.map((account) => [account.id, account.balance]));
    const date = await this.repository.accounts.findFirstDate(accountId, toIsoDate(this.now()));
    let total = 0;
    for (const pot of fresh) {
      const potAccountId = requirePresent(potAccounts.get(pot.id)).accountId;
      const opening = pot.balance - requirePresent(balances.get(potAccountId));
      if (opening === 0) {
        continue;
      }
      const added = await this.repository.imports.importNew(accountId, [
        buildOpeningMove({ potId: pot.id, potAccountId, amount: opening, date }),
      ]);
      total += added.length > 0 ? opening : 0;
    }
    await this.repository.settings.setSetting(POT_OPENINGS_KEY, [...opened, ...fresh.map((pot) => pot.id)]);
    return total;
  }
}

interface OpeningMoveInput {
  potId: string;
  potAccountId: string;
  amount: Minor;
  date: string;
}

const buildOpeningMove = ({ potId, potAccountId, amount, date }: OpeningMoveInput): ImportedTransaction => ({
  importId: buildPotOpeningId(potId),
  date,
  amount: -amount,
  payee: 'Starting balance',
  memo: '',
  categoryId: TRANSFER_CATEGORY_ID,
  transferAccountId: potAccountId,
});
