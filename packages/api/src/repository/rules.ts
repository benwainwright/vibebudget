import {
  isPending,
  parseQuery,
  quoteValue,
  TRANSFER_CATEGORY_ID,
  TRANSFER_NEEDS_ACCOUNT,
  TRANSFER_PAYEE,
  TRANSFER_PAYEE_FIXED,
  RULE_DOES_NOTHING,
  type MergePayeesInput,
  type PayeeSummary,
  type PayeeTagsInput,
  type QueryNode,
  type RecentTransaction,
  type IsoDate,
  type Month,
  type Rule,
  type RuleInput,
  type ToCategorise,
  type UpdateRuleInput,
} from '@budget/core';
import { and, asc, desc, eq, gte, inArray, isNull, like, sql } from 'drizzle-orm';
import * as schema from '../db/schema.ts';
import { BadRequestError, NotFoundError } from '../errors.ts';
import { RULE_COLUMNS, id, NEWEST_FIRST, ON_BOOKS, SHOWN_PAYEE, toTransaction } from './shared.ts';
import { ScheduleStore } from './schedules.ts';

/** The payees a query names exactly, if that's all it does: `payee = a` or `payee in [a, b]`. */
function payeesIn(query: string): string[] | null {
  // A saved rule's query always reads.
  const { query: node } = parseQuery(query) as { query: QueryNode | null };
  if (node?.type === 'compare' && node.field === 'payee' && node.operator === '=') return [node.value as string];
  if (node?.type === 'in' && node.field === 'payee') return node.values as string[];
  return null;
}

/** Rules, payees, and what still needs a category. */
export class RuleStore extends ScheduleStore {
  async listRules(): Promise<Rule[]> {
    return this.db.select(RULE_COLUMNS).from(schema.rules).orderBy(asc(schema.rules.sortOrder), asc(schema.rules.id));
  }

  /** Checks a rule's transfer account, which only a transfer rule keeps. */
  protected async ruleTransfer(categoryId: string | null, transferAccountId: string | null | undefined): Promise<string | null> {
    if (categoryId !== TRANSFER_CATEGORY_ID) return null;
    if (!transferAccountId) throw new BadRequestError(TRANSFER_NEEDS_ACCOUNT);
    await this.getAccount(transferAccountId);
    return transferAccountId;
  }

  /** Adds a rule at the end of the list, or with `first`, at the top. */
  async createRule(input: RuleInput, { first = false } = {}): Promise<Rule> {
    await this.requireCategory(input.categoryId, true);
    input = { ...input, transferAccountId: await this.ruleTransfer(input.categoryId, input.transferAccountId) };
    const [{ next }] = (await this.db
      .select({
        next: first
          ? sql<number>`coalesce(min(${schema.rules.sortOrder}), 1) - 1`
          : sql<number>`coalesce(max(${schema.rules.sortOrder}), 0) + 1`,
      })
      .from(schema.rules)) as [{ next: number }];
    const [rule] = (await this.db
      .insert(schema.rules)
      .values({ id: id(), ...input, sortOrder: Number(next) })
      .returning(RULE_COLUMNS)) as [Rule];
    return rule;
  }

  async updateRule(ruleId: string, changes: UpdateRuleInput): Promise<Rule> {
    await this.requireCategory(changes.categoryId, true);
    if (changes.categoryId !== undefined || changes.transferAccountId !== undefined) {
      const [current] = await this.db.select().from(schema.rules).where(eq(schema.rules.id, ruleId));
      if (!current) throw new NotFoundError('Rule', ruleId);
      changes = {
        ...changes,
        transferAccountId: await this.ruleTransfer(
          changes.categoryId !== undefined ? changes.categoryId : current.categoryId,
          changes.transferAccountId !== undefined ? changes.transferAccountId : current.transferAccountId,
        ),
      };
    }
    const [current] = await this.db.select().from(schema.rules).where(eq(schema.rules.id, ruleId));
    if (!current) throw new NotFoundError('Rule', ruleId);
    const next = { ...current, ...changes };
    if (next.categoryId === null && next.payee === null && next.memo === null) throw new BadRequestError(RULE_DOES_NOTHING);
    const [rule] = (await this.db.update(schema.rules).set(changes).where(eq(schema.rules.id, ruleId)).returning(RULE_COLUMNS)) as [Rule];
    return rule;
  }

  async deleteRule(ruleId: string): Promise<void> {
    const deleted = await this.db.delete(schema.rules).where(eq(schema.rules.id, ruleId)).returning({ id: schema.rules.id });
    if (deleted.length === 0) throw new NotFoundError('Rule', ruleId);
  }

  /** Puts rules in the order given. Rules left out keep their place after the listed ones. */
  async reorderRules(ids: readonly string[]): Promise<Rule[]> {
    await this.reorder(schema.rules, ids);
    return this.listRules();
  }

  /**
   * On-budget transactions in the month with no category, oldest first, then
   * pending card payments with none. A pending payment's key is "pending:",
   * its account and the bank's id for it.
   */
  async toCategorise(month: Month): Promise<ToCategorise[]> {
    const [transactions, pending] = await Promise.all([
      this.db
        .select({
          id: schema.transactions.id,
          accountId: schema.transactions.accountId,
          date: schema.transactions.date,
          amount: schema.transactions.amount,
          payee: schema.transactions.payee,
          memo: schema.transactions.memo,
        })
        .from(schema.transactions)
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(
          and(
            eq(schema.accounts.onBudget, true),
            ON_BOOKS,
            isNull(schema.transactions.categoryId),
            like(schema.transactions.date, `${month}-%`),
          ),
        )
        .orderBy(asc(schema.transactions.date), asc(schema.transactions.id)),
      this.db
        .select({
          accountId: schema.pendingTransactions.accountId,
          importId: schema.pendingTransactions.importId,
          date: schema.pendingTransactions.date,
          amount: schema.pendingTransactions.amount,
          payee: schema.pendingTransactions.payee,
          memo: schema.pendingTransactions.memo,
        })
        .from(schema.pendingTransactions)
        .innerJoin(schema.accounts, eq(schema.pendingTransactions.accountId, schema.accounts.id))
        .where(
          and(
            eq(schema.accounts.onBudget, true),
            isNull(schema.pendingTransactions.categoryId),
            // Paired with one typed in, it has that one's category.
            sql`not exists (select 1 from ${schema.transactions} typed where typed.account_id = ${schema.pendingTransactions.accountId}
              and typed.pending_import_id = ${schema.pendingTransactions.importId} and typed.awaiting_bank)`,
          ),
        )
        .orderBy(asc(schema.pendingTransactions.date), asc(schema.pendingTransactions.importId)),
    ]);
    return [
      ...transactions.map(({ id, ...row }) => ({ key: id, importId: null, ...row }) as ToCategorise),
      ...pending.map((row) => ({ key: `pending:${row.accountId}:${row.importId}`, ...row }) as ToCategorise),
    ];
  }

  /**
   * The latest transactions in every account, pending card payments among
   * them, newest first, then any older ones still without a category, which
   * stay until they have one. History from before the budget starts isn't
   * waiting for categories, so it doesn't stay. Transfers, such as moves to
   * and from pots, are left out.
   */
  async recentTransactions(limit: number, today: IsoDate): Promise<RecentTransaction[]> {
    const start = await this.budgetStart(today);
    const [latest, waiting, pending] = await Promise.all([
      this.db
        .select()
        .from(schema.transactions)
        .where(and(ON_BOOKS, sql`${schema.transactions.categoryId} is distinct from ${TRANSFER_CATEGORY_ID}`))
        .orderBy(...NEWEST_FIRST)
        .limit(limit),
      this.db
        .select()
        .from(schema.transactions)
        .where(and(ON_BOOKS, isNull(schema.transactions.categoryId), gte(schema.transactions.date, `${start}-01`)))
        .orderBy(...NEWEST_FIRST),
      this.listPending(),
    ]);
    const listed = new Set(latest.map((row) => row.id));
    const rows = [...latest, ...waiting.filter((row) => !listed.has(row.id))];
    const stays = new Set(waiting.map((row) => row.id));
    // On the same day, what's still pending is the newer.
    return [
      ...pending.filter((payment) => payment.categoryId !== TRANSFER_CATEGORY_ID),
      ...(await this.withSplits(rows.map(toTransaction))),
    ]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((item, index) => index < limit || (isPending(item) ? item.categoryId === null : stays.has(item.id)));
  }

  /** Each payee you've tagged, by name, with its tags. */
  async payeeTagMap(): Promise<Map<string, string[]>> {
    const rows = await this.db.select().from(schema.payeeTags);
    return new Map(rows.map((row) => [row.payee, row.tags]));
  }

  /** Gives a payee these tags in place of any it had. */
  async setPayeeTags({ payee, tags }: PayeeTagsInput): Promise<PayeeTagsInput> {
    if (tags.length === 0) await this.db.delete(schema.payeeTags).where(eq(schema.payeeTags.payee, payee));
    else {
      await this.db.insert(schema.payeeTags).values({ payee, tags }).onConflictDoUpdate({ target: schema.payeeTags.payee, set: { tags } });
    }
    return { payee, tags };
  }

  /** Every payee in use, most used first, with how many rules rename other payees to it, and its tags. */
  async listPayees(): Promise<PayeeSummary[]> {
    const [rows, rules, tags] = await Promise.all([
      this.db
        .select({
          name: SHOWN_PAYEE,
          count: sql<number>`count(*)::int`,
          lastDate: sql<string>`max(${schema.transactions.date})`,
        })
        .from(schema.transactions)
        .where(sql`${SHOWN_PAYEE} <> ''`)
        .groupBy(SHOWN_PAYEE)
        .orderBy(desc(sql`count(*)`), asc(SHOWN_PAYEE)),
      this.listRules(),
      this.payeeTagMap(),
    ]);
    return rows.map((row) => ({
      ...row,
      renamedFrom: rules.filter((rule) => rule.payee === row.name).length,
      tags: tags.get(row.name) ?? [],
    }));
  }

  /**
   * One rule renaming all the payees to `name`. A rule already doing that from
   * an earlier merge takes the new ones too, so each name has one rule.
   */
  private async renameRule(payees: string[], name: string): Promise<Rule> {
    const ruleName = `Rename to ${name}`;
    const existing = (await this.listRules()).find((rule) => rule.name === ruleName && rule.payee === name);
    const earlier = existing ? payeesIn(existing.query) : null;
    const all = [...new Set([...(earlier ?? []), ...payees])];
    const query = all.length === 1 ? `payee = ${quoteValue(all[0] as string)}` : `payee in [${all.map(quoteValue).join(', ')}]`;
    if (existing && earlier) return this.updateRule(existing.id, { query });
    // At the top, where it's read first, as the rules below go by the new name.
    return this.createRule(
      { name: ruleName, enabled: true, query, categoryId: null, transferAccountId: null, payee: name, memo: null },
      { first: true },
    );
  }

  /**
   * Has rules that rename payees to one of `others` rename them to `name`
   * instead. A payee is only renamed once, so they'd otherwise bring back a
   * name that has been merged away.
   */
  private async followRename(others: readonly string[], name: string): Promise<void> {
    for (const rule of await this.listRules()) {
      if (rule.payee === null || !others.includes(rule.payee)) continue;
      const made = rule.name === `Rename to ${rule.payee}`;
      await this.updateRule(rule.id, { payee: name, ...(made ? { name: `Rename to ${name}` } : {}) });
    }
  }

  /**
   * Gives every transaction (and pending payment) with one of the payees the
   * new name, and, if asked, adds a rule for each, so later ones get it too.
   */
  async mergePayees({ payees, name, addRules }: MergePayeesInput): Promise<{ renamed: number; rules: Rule[] }> {
    if ([name, ...payees].includes(TRANSFER_PAYEE)) throw new BadRequestError(TRANSFER_PAYEE_FIXED);
    const others = [...new Set(payees)].filter((payee) => payee !== name);
    const renamed = others.length
      ? (
          await this.db
            .update(schema.transactions)
            .set({ payee: name })
            .where(inArray(schema.transactions.payee, others))
            .returning({ id: schema.transactions.id })
        ).length
      : 0;
    if (others.length) {
      await this.db.update(schema.pendingTransactions).set({ payee: name }).where(inArray(schema.pendingTransactions.payee, others));
      // The payee they become has all their tags.
      const tagged = await this.payeeTagMap();
      const tags = [...new Set([name, ...others].flatMap((payee) => tagged.get(payee) ?? []))].sort();
      await this.db.delete(schema.payeeTags).where(inArray(schema.payeeTags.payee, others));
      if (tags.length > 0) await this.setPayeeTags({ payee: name, tags });
    }
    const rules: Rule[] = [];
    const variants = others.filter((other) => other.trim() !== '');
    if (addRules && variants.length > 0) {
      await this.followRename(variants, name);
      rules.push(await this.renameRule(variants, name));
    }
    return { renamed, rules };
  }
}
