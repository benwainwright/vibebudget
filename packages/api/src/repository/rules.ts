import {
  type Rule,
  TRANSFER_CATEGORY_ID,
  TRANSFER_NEEDS_ACCOUNT,
  type RuleInput,
  type UpdateRuleInput,
  RULE_DOES_NOTHING,
} from '@budget/core';
import { RULE_COLUMNS, id, type TransactionLinks, type PendingKey } from './shared.ts';
import * as schema from '../db/schema.ts';
import { asc, sql, eq, and } from 'drizzle-orm';
import { BadRequestError, NotFoundError } from '../errors.ts';
import { reorder } from './reorder.ts';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

/** Rules, and what they chose for transactions. */
export class RulesStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  async listRules(): Promise<Rule[]> {
    return this.db.select(RULE_COLUMNS).from(schema.rules).orderBy(asc(schema.rules.sortOrder), asc(schema.rules.id));
  }

  /** Checks a rule's transfer account, which only a transfer rule keeps. */
  private async ruleTransfer(categoryId: string | null, transferAccountId: string | null | undefined): Promise<string | null> {
    if (categoryId !== TRANSFER_CATEGORY_ID) return null;
    if (!transferAccountId) throw new BadRequestError(TRANSFER_NEEDS_ACCOUNT);
    await this.repository.accounts.getAccount(transferAccountId);
    return transferAccountId;
  }

  /** Adds a rule at the end of the list, or with `first`, at the top. */
  async createRule(input: RuleInput, { first = false } = {}): Promise<Rule> {
    await this.repository.categories.requireCategory(input.categoryId, true);
    const transferAccountId = await this.ruleTransfer(input.categoryId, input.transferAccountId);
    const [{ next }] = (await this.db
      .select({
        next: first
          ? sql<number>`coalesce(min(${schema.rules.sortOrder}), 1) - 1`
          : sql<number>`coalesce(max(${schema.rules.sortOrder}), 0) + 1`,
      })
      .from(schema.rules)) as [{ next: number }];
    const [rule] = (await this.db
      .insert(schema.rules)
      .values({ id: id(), ...input, transferAccountId, sortOrder: next })
      .returning(RULE_COLUMNS)) as [Rule];
    return rule;
  }

  async updateRule(ruleId: string, changes: UpdateRuleInput): Promise<Rule> {
    await this.repository.categories.requireCategory(changes.categoryId, true);
    const [current] = await this.db.select().from(schema.rules).where(eq(schema.rules.id, ruleId));
    if (!current) throw new NotFoundError('Rule', ruleId);
    const next = { ...current, ...changes };
    const saved =
      changes.categoryId === undefined && changes.transferAccountId === undefined
        ? changes
        : { ...changes, transferAccountId: await this.ruleTransfer(next.categoryId, next.transferAccountId) };
    if (next.categoryId === null && next.payee === null && next.memo === null) throw new BadRequestError(RULE_DOES_NOTHING);
    const [rule] = (await this.db.update(schema.rules).set(saved).where(eq(schema.rules.id, ruleId)).returning(RULE_COLUMNS)) as [Rule];
    return rule;
  }

  async deleteRule(ruleId: string): Promise<void> {
    const deleted = await this.db.delete(schema.rules).where(eq(schema.rules.id, ruleId)).returning({ id: schema.rules.id });
    if (deleted.length === 0) throw new NotFoundError('Rule', ruleId);
  }

  /** Puts rules in the order given. Rules left out keep their place after the listed ones. */
  async reorderRules(ids: readonly string[]): Promise<Rule[]> {
    await reorder(this.db, schema.rules, ids);
    return this.listRules();
  }

  /** Saves new categories, recurring links, payees and memos worked out by the rules. A payee or memo left out stays. */
  async saveLinks(links: readonly TransactionLinks[]): Promise<void> {
    for (const { id: transactionId, categoryId, recurringId, transferAccountId, payee, memo } of links) {
      const [row] = (await this.db
        .update(schema.transactions)
        .set({
          // One before it may have made this the other side of a transfer, which it stays.
          categoryId: sql`case when ${schema.transactions.transferId} is null then ${categoryId} else ${schema.transactions.categoryId} end`,
          recurringId,
          payee,
          memo,
        })
        .where(eq(schema.transactions.id, transactionId))
        .returning({ transferId: schema.transactions.transferId })) as [{ transferId: string | null }];
      if (transferAccountId && row.transferId === null) await this.repository.transfers.makeTransfer(transactionId, transferAccountId);
    }
  }

  /** Fills in what rules chose for pending payments, leaving the ones you chose yourself. */
  async savePendingLinks(links: readonly (PendingKey & Omit<TransactionLinks, 'id'>)[]): Promise<void> {
    for (const { accountId, importId, categoryId, recurringId, transferAccountId } of links) {
      await this.db
        .update(schema.pendingTransactions)
        .set({ categoryId, recurringId, transferAccountId })
        .where(
          and(
            eq(schema.pendingTransactions.accountId, accountId),
            eq(schema.pendingTransactions.importId, importId),
            eq(schema.pendingTransactions.chosen, false),
          ),
        );
    }
  }
}
