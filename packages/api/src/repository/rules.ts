import {
  definedOnly,
  type Rule,
  TRANSFER_CATEGORY_ID,
  TRANSFER_NEEDS_ACCOUNT,
  type RuleInput,
  type UpdateRuleInput,
  RULE_DOES_NOTHING,
  hasText,
  required,
} from '@budget/core';
import {
  FIRST_KNOWN_PAYEE,
  RULE_COLUMNS,
  id,
  type TransactionLinks,
  type PendingKey,
} from './shared.ts';
import * as schema from '#src/db/schema.ts';
import { asc, sql, eq, and } from 'drizzle-orm';
import { BadRequestError, NotFoundError } from '#src/errors.ts';
import { reorder } from './reorder.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

export class RulesStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async listRules(): Promise<Rule[]> {
    return this.database
      .select(RULE_COLUMNS)
      .from(schema.rules)
      .orderBy(asc(schema.rules.sortOrder), asc(schema.rules.id));
  }

  public async createRule(input: RuleInput, { first = false } = {}): Promise<Rule> {
    await this.repository.categories.requireCategory(input.categoryId, true);
    const transferAccountId = await this.ruleTransfer(input.categoryId, input.transferAccountId);
    const [last] = await this.database
      .select({
        next: first
          ? sql<number>`coalesce(min(${schema.rules.sortOrder}), 1) - 1`
          : sql<number>`coalesce(max(${schema.rules.sortOrder}), 0) + 1`,
      })
      .from(schema.rules);
    const [rule] = await this.database
      .insert(schema.rules)
      .values({ id: id(), ...input, transferAccountId, sortOrder: required(last).next })
      .returning(RULE_COLUMNS);
    return required(rule);
  }

  public async updateRule(ruleId: string, changes: UpdateRuleInput): Promise<Rule> {
    await this.repository.categories.requireCategory(changes.categoryId, true);
    const [current] = await this.database
      .select()
      .from(schema.rules)
      .where(eq(schema.rules.id, ruleId));
    if (!current) {
      throw new NotFoundError('Rule', ruleId);
    }
    const next = { ...current, ...definedOnly(changes) };
    const saved =
      changes.categoryId === undefined && changes.transferAccountId === undefined
        ? changes
        : {
            ...changes,
            transferAccountId: await this.ruleTransfer(next.categoryId, next.transferAccountId),
          };
    if (next.categoryId === null && next.payee === null && next.memo === null) {
      throw new BadRequestError(RULE_DOES_NOTHING);
    }
    const [rule] = await this.database
      .update(schema.rules)
      .set(saved)
      .where(eq(schema.rules.id, ruleId))
      .returning(RULE_COLUMNS);
    return required(rule);
  }

  public async deleteRule(ruleId: string): Promise<void> {
    const deleted = await this.database
      .delete(schema.rules)
      .where(eq(schema.rules.id, ruleId))
      .returning({ id: schema.rules.id });
    if (deleted.length === 0) {
      throw new NotFoundError('Rule', ruleId);
    }
  }

  public async reorderRules(ids: readonly string[]): Promise<Rule[]> {
    await reorder({ database: this.database, table: schema.rules, ids });
    return this.listRules();
  }

  public async saveLinks(links: readonly TransactionLinks[]): Promise<void> {
    for (const {
      id: transactionId,
      categoryId,
      recurringId,
      transferAccountId,
      payee,
      memo,
    } of links) {
      const [row] = await this.database
        .update(schema.transactions)
        .set({
          categoryId: sql`case when ${schema.transactions.transferId} is null then ${categoryId} else ${schema.transactions.categoryId} end`,
          recurringId,
          payee,
          ...(payee !== undefined && { bankPayee: FIRST_KNOWN_PAYEE }),
          memo,
        })
        .where(eq(schema.transactions.id, transactionId))
        .returning({ transferId: schema.transactions.transferId });
      if (hasText(transferAccountId) && required(row).transferId === null) {
        await this.repository.transfers.makeTransfer(transactionId, transferAccountId);
      }
    }
  }

  public async savePendingLinks(
    links: readonly (PendingKey & Omit<TransactionLinks, 'id'>)[],
  ): Promise<void> {
    for (const { accountId, importId, categoryId, recurringId, transferAccountId } of links) {
      await this.database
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

  private async ruleTransfer(
    categoryId: string | null,
    transferAccountId: string | null | undefined,
  ): Promise<string | null> {
    if (categoryId !== TRANSFER_CATEGORY_ID) {
      return null;
    }
    if (!hasText(transferAccountId)) {
      throw new BadRequestError(TRANSFER_NEEDS_ACCOUNT);
    }
    await this.repository.accounts.getAccount(transferAccountId);
    return transferAccountId;
  }
}
