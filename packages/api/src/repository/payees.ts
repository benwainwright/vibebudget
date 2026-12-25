import { sql, and, desc, eq, asc, inArray } from 'drizzle-orm';
import * as schema from '../db/schema.ts';
import {
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  type Transaction,
  type PayeeTagsInput,
  type PayeeSummary,
  type Rule,
  quoteValue,
  type MergePayeesInput,
  TRANSFER_PAYEE,
  TRANSFER_PAYEE_FIXED,
  similarPayees,
  type NotSamePayeesInput,
  pairKey,
  parseQuery,
  type QueryNode,
} from '@budget/core';
import { SHOWN_PAYEE } from './shared.ts';
import { BadRequestError } from '../errors.ts';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

/** The payees a query names exactly, if that's all it does: `payee = a` or `payee in [a, b]`. */
function payeesIn(query: string): string[] | null {
  // A saved rule's query always reads.
  const { query: node } = parseQuery(query) as { query: QueryNode | null };
  if (node?.type === 'compare' && node.field === 'payee' && node.operator === '=') return [node.value as string];
  if (node?.type === 'in' && node.field === 'payee') return node.values as string[];
  return null;
}

/** The setting keeping the pairs of payees you said aren't the same. */
const NOT_SAME = 'payees-not-same';

/** Payees, their tags and their names. */
export class PayeesStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  /**
   * The category most recently used for each of these payees (in lower case),
   * for auto-categorising imports. Only the payees asked about, one row each,
   * so a sync or webhook doesn't read every transaction there has ever been.
   */
  async payeeCategories(payees: readonly string[]): Promise<Map<string, string>> {
    const wanted = [...new Set(payees.map((payee) => payee.toLowerCase()).filter((payee) => payee !== ''))];
    if (wanted.length === 0) return new Map();
    const rows = await this.db
      .selectDistinctOn([sql`lower(${schema.transactions.payee})`], {
        payee: sql<string>`lower(${schema.transactions.payee})`,
        categoryId: schema.transactions.categoryId,
      })
      .from(schema.transactions)
      .where(
        and(
          // A transfer needs its other account, which a payee's last category doesn't say.
          sql`${schema.transactions.categoryId} is not null and ${schema.transactions.categoryId} not in (${SPLIT_CATEGORY_ID}, ${TRANSFER_CATEGORY_ID})`,
          // One parameter however many there are, written as a Postgres array.
          sql`lower(${schema.transactions.payee}) = any(${`{${wanted.map((payee) => `"${payee.replace(/["\\]/g, '\\$&')}"`).join(',')}}`}::text[])`,
        ),
      )
      .orderBy(sql`lower(${schema.transactions.payee})`, desc(schema.transactions.date), desc(schema.transactions.createdAt));
    return new Map(rows.map((row) => [row.payee, row.categoryId as string]));
  }

  /**
   * The category of the last other transaction to this transaction's payee,
   * up to its date: what auto-categorising by payee would have given it.
   */
  async previousPayeeCategory(transaction: Pick<Transaction, 'id' | 'payee' | 'date'>): Promise<string | null> {
    const [row] = await this.db
      .select({ categoryId: schema.transactions.categoryId })
      .from(schema.transactions)
      .where(
        and(
          sql`${schema.transactions.categoryId} is not null and ${schema.transactions.categoryId} not in (${SPLIT_CATEGORY_ID}, ${TRANSFER_CATEGORY_ID})`,
          sql`lower(${schema.transactions.payee}) = ${transaction.payee.toLowerCase()}`,
          sql`${schema.transactions.id} <> ${transaction.id}`,
          sql`${schema.transactions.date} <= ${transaction.date}`,
        ),
      )
      .orderBy(desc(schema.transactions.date), desc(schema.transactions.createdAt))
      .limit(1);
    return row?.categoryId ?? null;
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
      this.repository.rules.listRules(),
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
    const existing = (await this.repository.rules.listRules()).find((rule) => rule.name === ruleName && rule.payee === name);
    const earlier = existing ? payeesIn(existing.query) : null;
    const all = [...new Set([...(earlier ?? []), ...payees])];
    const query = all.length === 1 ? `payee = ${quoteValue(all[0] as string)}` : `payee in [${all.map(quoteValue).join(', ')}]`;
    if (existing && earlier) return this.repository.rules.updateRule(existing.id, { query });
    // At the top, where it's read first, as the rules below go by the new name.
    return this.repository.rules.createRule(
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
    for (const rule of await this.repository.rules.listRules()) {
      if (rule.payee === null || !others.includes(rule.payee)) continue;
      const made = rule.name === `Rename to ${rule.payee}`;
      await this.repository.rules.updateRule(rule.id, { payee: name, ...(made ? { name: `Rename to ${name}` } : {}) });
    }
  }

  /**
   * Gives every transaction (and pending payment) with one of the payees the
   * new name, and, if asked, adds a rule for each, so later ones get it too.
   */
  async mergePayees({ payees, name, addRules }: MergePayeesInput): Promise<{ renamed: number; rules: Rule[] }> {
    if ([name, ...payees].includes(TRANSFER_PAYEE)) throw new BadRequestError(TRANSFER_PAYEE_FIXED);
    const others = [...new Set(payees)].filter((payee) => payee !== name);
    if (others.length === 0) return { renamed: 0, rules: [] };
    const renamed = await this.renamePayees(others, name);
    await this.mergeTags(others, name);
    const variants = others.filter((other) => other.trim() !== '');
    if (!addRules || variants.length === 0) return { renamed, rules: [] };
    await this.followRename(variants, name);
    return { renamed, rules: [await this.renameRule(variants, name)] };
  }

  private async renamePayees(payees: string[], name: string): Promise<number> {
    const { transactions, pendingTransactions } = schema;
    const renamed = await this.db
      .update(transactions)
      .set({ payee: name })
      .where(inArray(transactions.payee, payees))
      .returning({ id: transactions.id });
    await this.db.update(pendingTransactions).set({ payee: name }).where(inArray(pendingTransactions.payee, payees));
    return renamed.length;
  }

  /** The payee they become has all their tags. */
  private async mergeTags(payees: string[], name: string): Promise<void> {
    const tagged = await this.payeeTagMap();
    const tags = [...new Set([name, ...payees].flatMap((payee) => tagged.get(payee) ?? []))].sort();
    await this.db.delete(schema.payeeTags).where(inArray(schema.payeeTags.payee, payees));
    if (tags.length > 0) await this.setPayeeTags({ payee: name, tags });
  }

  /** Payees that look like one under several names, to merge, leaving out those you said aren't. */
  async similarPayees(): Promise<PayeeSummary[][]> {
    const [payees, notSame] = await Promise.all([this.listPayees(), this.repository.settings.getSetting<string[]>(NOT_SAME)]);
    // Transfers' payee is never merged with another.
    return similarPayees(
      payees.filter((payee) => payee.name !== TRANSFER_PAYEE),
      new Set(notSame ?? []),
    );
  }

  /**
   * Says these payees aren't one another, or that one isn't any of the
   * others, so they're no longer suggested together.
   */
  async markNotSame(input: NotSamePayeesInput): Promise<void> {
    const pairs = new Set((await this.repository.settings.getSetting<string[]>(NOT_SAME)) ?? []);
    const apart =
      'payee' in input
        ? input.others.map((other) => [input.payee, other] as const)
        : input.payees.flatMap((a, index) => input.payees.slice(index + 1).map((b) => [a, b] as const));
    for (const [a, b] of apart) if (a !== b) pairs.add(pairKey(a, b));
    await this.repository.settings.setSetting(NOT_SAME, [...pairs]);
  }
}
