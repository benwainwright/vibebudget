import { type AccountRow, type PotAccountRow, toIso, createId, ON_BOOKS, type PotTransferRecord } from './shared.ts';
import * as schema from '#src/db/schema.ts';
import { eq, and, isNotNull, asc, inArray, like, desc, lt, ne, or, sql } from 'drizzle-orm';
import { BadRequestError, NotFoundError } from '#src/errors.ts';
import { requirePresent, TRANSFER_CATEGORY_ID } from '@budget/core';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

export class PotsStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async findPotAccounts(accountId: string): Promise<Map<string, PotAccountRow>> {
    const rows = await this.database
      .select({
        id: schema.accounts.id,
        potId: schema.accounts.externalId,
        name: schema.accounts.name,
        closed: schema.accounts.closed,
        spentOn: schema.accounts.spentOn,
        createdAt: schema.accounts.createdAt,
      })
      .from(schema.accounts)
      .where(eq(schema.accounts.potOf, accountId));
    return new Map(
      rows.map((row) => {
        const potId = requirePresent(row.potId);
        return [potId, { ...row, potId, createdAt: toIso(row.createdAt) }];
      }),
    );
  }

  public async listBillsPaidFrom({ id, potId }: Pick<PotAccountRow, 'id' | 'potId'>): Promise<{ date: string; amount: number }[]> {
    const { transactions } = schema;
    return this.database
      .select({ date: transactions.date, amount: transactions.amount })
      .from(transactions)
      .where(
        and(
          eq(transactions.potId, potId),
          ne(transactions.accountId, id),
          lt(transactions.amount, 0),
          sql`${transactions.transferAccountId} is distinct from ${id}`,
        ),
      );
  }

  public async listAccountWithItsPots(accountId: string): Promise<string[]> {
    const { accounts } = schema;
    const main = sql`(select coalesce(own.pot_of, own.id) from ${accounts} own where own.id = ${accountId})`;
    const rows = await this.database
      .select({ id: accounts.id })
      .from(accounts)
      .where(or(eq(accounts.id, main), eq(accounts.potOf, main)));
    return rows.map((row) => row.id);
  }

  public async savePotAccount(
    parent: { id: string; bankLinkId: string; currency: string },
    pot: { id: string; name: string; deleted: boolean },
  ) {
    const values = { name: pot.name, closed: pot.deleted, bankLinkId: parent.bankLinkId };
    const [saved] = await this.database
      .insert(schema.accounts)
      .values({ id: createId(), type: 'savings', currency: parent.currency, externalId: pot.id, potOf: parent.id, ...values })
      .onConflictDoUpdate({ target: schema.accounts.externalId, set: values })
      .returning({ id: schema.accounts.id });
    return requirePresent(saved).id;
  }

  public async requirePotToHold(potId: string | null | undefined): Promise<void> {
    if (potId === null || potId === undefined) {
      return;
    }
    const [spent] = await this.database
      .select({ name: schema.accounts.name })
      .from(schema.accounts)
      .where(and(eq(schema.accounts.externalId, potId), isNotNull(schema.accounts.spentOn)));
    if (spent) {
      throw new BadRequestError(`Money put in ${spent.name} counts as spent, so it can’t hold the budget’s money`);
    }
  }

  public async setPotSpending(accountId: string, categoryId: string | null): Promise<void> {
    const [pot] = await this.database.select().from(schema.accounts).where(eq(schema.accounts.id, accountId));
    if (!pot) {
      throw new NotFoundError('Account', accountId);
    }
    if (pot.potOf === null) {
      throw new BadRequestError('Only money put in a pot can count as spent');
    }
    if (pot.spentOn === categoryId) {
      return;
    }
    await this.repository.runAtOnce(({ pots }) =>
      categoryId === null ? pots.countAsTransfers(accountId) : pots.countAsSpent(pot, categoryId),
    );
  }

  public async recordPotTransfer(transfer: Omit<PotTransferRecord, 'id' | 'createdAt'>): Promise<PotTransferRecord> {
    const [row] = await this.database
      .insert(schema.potTransfers)
      .values({ id: createId(), ...transfer })
      .returning();
    return requirePresent(row);
  }

  public async listDonePotMoves(potId: string, start: string): Promise<string[]> {
    const { potTransfers } = schema;
    const rows = await this.database
      .select({ dedupeId: potTransfers.dedupeId })
      .from(potTransfers)
      .where(and(eq(potTransfers.potId, potId), eq(potTransfers.status, 'done'), like(potTransfers.dedupeId, `${start}%`)))
      .orderBy(desc(potTransfers.createdAt), desc(potTransfers.id));
    return rows.map((row) => row.dedupeId);
  }

  public async wasPotMoveMadeWithin(dedupeId: string, minutes: number): Promise<boolean> {
    const { potTransfers } = schema;
    const [made] = await this.database
      .select({ isRecent: sql<boolean>`coalesce(min(${potTransfers.createdAt}) > now() - make_interval(mins => ${minutes}), false)` })
      .from(potTransfers)
      .where(and(eq(potTransfers.dedupeId, dedupeId), eq(potTransfers.status, 'done')));
    return requirePresent(made).isRecent;
  }

  private async countAsTransfers(accountId: string): Promise<void> {
    await this.database.update(schema.accounts).set({ spentOn: null, onBudget: true }).where(eq(schema.accounts.id, accountId));
    await this.database
      .update(schema.transactions)
      .set({ categoryId: TRANSFER_CATEGORY_ID, categoryByHand: false })
      .where(eq(schema.transactions.transferAccountId, accountId));
    await this.database
      .update(schema.transactionSplits)
      .set({ categoryId: TRANSFER_CATEGORY_ID })
      .where(eq(schema.transactionSplits.transferAccountId, accountId));
  }

  private async countAsSpent(pot: AccountRow, categoryId: string): Promise<void> {
    const { accounts, transactions, transactionSplits } = schema;
    await this.requireHoldsNothing(pot);
    await this.database.update(accounts).set({ spentOn: categoryId, onBudget: false }).where(eq(accounts.id, pot.id));
    const moves = pot.spentOn === null ? await this.listMovesSinceEmpty(pot.id) : null;
    for (const table of [transactions, transactionSplits]) {
      const counted = and(
        eq(table.transferAccountId, pot.id),
        eq(table.categoryId, pot.spentOn ?? TRANSFER_CATEGORY_ID),
        moves ? inArray(table.transferId, moves) : undefined,
      );
      await this.database.update(table).set({ categoryId }).where(counted);
    }
  }

  private async requireHoldsNothing(pot: AccountRow): Promise<void> {
    const { categories, categoryGroups } = schema;
    const potId = requirePresent(pot.externalId);
    const holding = [
      ...(await this.database.select({ name: categoryGroups.name }).from(categoryGroups).where(eq(categoryGroups.potId, potId))),
      ...(await this.database.select({ name: categories.name }).from(categories).where(eq(categories.potId, potId))),
    ];
    if (holding.length === 0) {
      return;
    }
    const names = holding.map(({ name }) => name).join(', ');
    throw new BadRequestError(`${pot.name} holds the money budgeted for ${names}. Choose another pot for that first.`);
  }

  private async listMovesSinceEmpty(accountId: string): Promise<string[]> {
    const { transactions } = schema;
    const ledger = await this.database
      .select({ id: transactions.id, amount: transactions.amount })
      .from(transactions)
      .where(and(eq(transactions.accountId, accountId), ON_BOOKS))
      .orderBy(asc(transactions.date), asc(transactions.createdAt), asc(transactions.id));
    let balance = 0;
    const balances = ledger.map((row) => (balance += row.amount));
    return ledger.slice(balances.lastIndexOf(0) + 1).map((row) => row.id);
  }
}
