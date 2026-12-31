import {
  pickDefined,
  type Rule,
  TRANSFER_CATEGORY_ID,
  TRANSFER_NEEDS_ACCOUNT,
  type RuleInput,
  type UpdateRuleInput,
  RULE_DOES_NOTHING,
  hasText,
  requirePresent,
} from '@budget/core';
import { FIRST_KNOWN_PAYEE, RULE_COLUMNS, createId, type TransactionLinks } from './shared.ts';
import * as schema from '#src/db/schema.ts';
import { asc, sql, eq } from 'drizzle-orm';
import { BadRequestError, NotFoundError } from '#src/errors.ts';
import { putBefore, reorder } from './reorder.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

export class RulesStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async listRules(): Promise<Rule[]> {
    return this.database.select(RULE_COLUMNS).from(schema.rules).orderBy(asc(schema.rules.sortOrder), asc(schema.rules.id));
  }

  public async createRule(input: RuleInput, { first = false } = {}): Promise<Rule> {
    await this.repository.categories.requireCategory(input.categoryId, true);
    const transferAccountId = await this.findRuleTransfer(input.categoryId, input.transferAccountId);
    const [last] = await this.database
      .select({
        next: first
          ? sql<number>`coalesce(min(${schema.rules.sortOrder}), 1) - 1`
          : sql<number>`coalesce(max(${schema.rules.sortOrder}), 0) + 1`,
      })
      .from(schema.rules);
    const [rule] = await this.database
      .insert(schema.rules)
      .values({ id: createId(), ...input, transferAccountId, sortOrder: requirePresent(last).next })
      .returning(RULE_COLUMNS);
    return requirePresent(rule);
  }

  public async createRuleBefore(input: RuleInput, before: string | null): Promise<Rule> {
    return this.repository.runAtOnce(({ rules }) => rules.createThenPlace(input, before));
  }

  public async updateRule(ruleId: string, changes: UpdateRuleInput): Promise<Rule> {
    await this.repository.categories.requireCategory(changes.categoryId, true);
    const [current] = await this.database.select().from(schema.rules).where(eq(schema.rules.id, ruleId));
    if (!current) {
      throw new NotFoundError('Rule', ruleId);
    }
    const next = { ...current, ...pickDefined(changes) };
    const saved =
      changes.categoryId === undefined && changes.transferAccountId === undefined
        ? changes
        : { ...changes, transferAccountId: await this.findRuleTransfer(next.categoryId, next.transferAccountId) };
    if (next.categoryId === null && next.payee === null && next.memo === null) {
      throw new BadRequestError(RULE_DOES_NOTHING);
    }
    const [rule] = await this.database.update(schema.rules).set(saved).where(eq(schema.rules.id, ruleId)).returning(RULE_COLUMNS);
    return requirePresent(rule);
  }

  public async deleteRule(ruleId: string): Promise<void> {
    const deleted = await this.database.delete(schema.rules).where(eq(schema.rules.id, ruleId)).returning({ id: schema.rules.id });
    if (deleted.length === 0) {
      throw new NotFoundError('Rule', ruleId);
    }
  }

  public async reorderRules(ids: readonly string[]): Promise<Rule[]> {
    await reorder({ database: this.database, table: schema.rules, ids });
    return this.listRules();
  }

  public async saveLinks(links: readonly TransactionLinks[]): Promise<void> {
    if (links.length > 0) {
      await this.repository.runAtOnce(({ rules }) => rules.saveEachLink(links));
    }
  }

  private async createThenPlace(input: RuleInput, before: string | null): Promise<Rule> {
    const created = await this.createRule(input);
    if (before === null) {
      return created;
    }
    await putBefore({ database: this.database, table: schema.rules, id: created.id, before });
    const [placed] = await this.database.select(RULE_COLUMNS).from(schema.rules).where(eq(schema.rules.id, created.id));
    return requirePresent(placed);
  }

  private async saveEachLink(links: readonly TransactionLinks[]): Promise<void> {
    let waiting: TransactionLinks[] = [];
    for (const link of links) {
      waiting.push(link);
      if (!hasText(link.transferAccountId)) {
        continue;
      }
      await this.saveTogether(waiting);
      waiting = [];
      await this.setTransferUnlessTransferred(link.id, link.transferAccountId);
    }
    await this.saveTogether(waiting);
  }

  private async saveTogether(links: readonly TransactionLinks[]): Promise<void> {
    if (links.length === 0) {
      return;
    }
    const { transactions } = schema;
    await this.database
      .update(transactions)
      .set({
        categoryId: sql`case when ${transactions.transferId} is null then link."categoryId" else ${transactions.categoryId} end`,
        recurringId: sql`link."recurringId"`,
        bankPayee: sql`case when link."payee" is null then ${transactions.bankPayee} else ${FIRST_KNOWN_PAYEE} end`,
        payee: sql`coalesce(link."payee", ${transactions.payee})`,
        memo: sql`coalesce(link."memo", ${transactions.memo})`,
      })
      .from(
        sql`jsonb_to_recordset(${JSON.stringify(links)}::jsonb) as link("id" text, "categoryId" text, "recurringId" text, "payee" text, "memo" text)`,
      )
      .where(sql`${transactions.id} = link."id"`);
  }

  private async setTransferUnlessTransferred(transactionId: string, transferAccountId: string): Promise<void> {
    const { transferId } = await this.repository.transactions.getTransactionRow(transactionId);
    if (transferId === null) {
      await this.repository.transfers.makeTransfer(transactionId, transferAccountId);
    }
  }

  private async findRuleTransfer(categoryId: string | null, transferAccountId: string | null | undefined): Promise<string | null> {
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
