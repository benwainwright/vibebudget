import { sql, and, desc, eq, asc, inArray } from 'drizzle-orm';
import * as schema from '#src/db/schema.ts';
import {
  required,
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
  inTextOrder,
} from '@budget/core';
import { FIRST_KNOWN_PAYEE, SHOWN_PAYEE } from './shared.ts';
import { BadRequestError } from '#src/errors.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

const escaped = (text: string): string => text.replaceAll(/["\\]/g, (mark) => `\\${mark}`);

const quoted = (text: string): string => `"${escaped(text)}"`;

const textArray = (texts: readonly string[]): string =>
  `{${texts.map((text) => quoted(text)).join(',')}}`;

function payeesIn(query: string): string[] | null {
  const parsed = parseQuery(query);
  const node = parsed.ok ? parsed.query : null;
  if (node?.type === 'compare' && node.field === 'payee' && node.operator === '=') {
    return [String(node.value)];
  }
  if (node?.type === 'in' && node.field === 'payee') {
    return node.values.map(String);
  }
  return null;
}

const NOT_SAME = 'payees-not-same';

export class PayeesStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async payeeCategories(payees: readonly string[]): Promise<Map<string, string>> {
    const wanted = [
      ...new Set(payees.map((payee) => payee.toLowerCase()).filter((payee) => payee !== '')),
    ];
    if (wanted.length === 0) {
      return new Map();
    }
    const rows = await this.database
      .selectDistinctOn([sql`lower(${schema.transactions.payee})`], {
        payee: sql<string>`lower(${schema.transactions.payee})`,
        categoryId: schema.transactions.categoryId,
      })
      .from(schema.transactions)
      .where(
        and(
          sql`${schema.transactions.categoryId} is not null and ${schema.transactions.categoryId} not in (${SPLIT_CATEGORY_ID}, ${TRANSFER_CATEGORY_ID})`,
          sql`lower(${schema.transactions.payee}) = any(${textArray(wanted)}::text[])`,
        ),
      )
      .orderBy(
        sql`lower(${schema.transactions.payee})`,
        desc(schema.transactions.date),
        desc(schema.transactions.createdAt),
      );
    return new Map(rows.map((row) => [row.payee, required(row.categoryId)]));
  }

  public async previousPayeeCategory(
    transaction: Pick<Transaction, 'id' | 'payee' | 'date'>,
  ): Promise<string | null> {
    const [row] = await this.database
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

  public async payeeTagMap(): Promise<Map<string, string[]>> {
    const rows = await this.database.select().from(schema.payeeTags);
    return new Map(rows.map((row) => [row.payee, row.tags]));
  }

  public async setPayeeTags({ payee, tags }: PayeeTagsInput): Promise<PayeeTagsInput> {
    if (tags.length === 0) {
      await this.database.delete(schema.payeeTags).where(eq(schema.payeeTags.payee, payee));
    } else {
      await this.database
        .insert(schema.payeeTags)
        .values({ payee, tags })
        .onConflictDoUpdate({ target: schema.payeeTags.payee, set: { tags } });
    }
    return { payee, tags };
  }

  public async listPayees(): Promise<PayeeSummary[]> {
    const [rows, rules, tags] = await Promise.all([
      this.database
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

  public async mergePayees({
    payees,
    name,
    addRules,
  }: MergePayeesInput): Promise<{ renamed: number; rules: Rule[] }> {
    if ([name, ...payees].includes(TRANSFER_PAYEE)) {
      throw new BadRequestError(TRANSFER_PAYEE_FIXED);
    }
    const others = [...new Set(payees)].filter((payee) => payee !== name);
    if (others.length === 0) {
      return { renamed: 0, rules: [] };
    }
    const renamed = await this.renamePayees(others, name);
    await this.mergeTags(others, name);
    const variants = others.filter((other) => other.trim() !== '');
    if (!addRules || variants.length === 0) {
      return { renamed, rules: [] };
    }
    await this.followRename(variants, name);
    return { renamed, rules: [await this.renameRule(variants, name)] };
  }

  public async similarPayees(): Promise<PayeeSummary[][]> {
    const [payees, notSame] = await Promise.all([
      this.listPayees(),
      this.repository.settings.getSetting<string[]>(NOT_SAME),
    ]);
    return similarPayees(
      payees.filter((payee) => payee.name !== TRANSFER_PAYEE),
      new Set(notSame),
    );
  }

  public async markNotSame(input: NotSamePayeesInput): Promise<void> {
    const pairs = new Set(await this.repository.settings.getSetting<string[]>(NOT_SAME));
    const apart =
      'payee' in input
        ? input.others.map((other) => [input.payee, other] as const)
        : input.payees.flatMap((first, index) =>
            input.payees.slice(index + 1).map((second) => [first, second] as const),
          );
    for (const [first, second] of apart) {
      if (first !== second) {
        pairs.add(pairKey(first, second));
      }
    }
    await this.repository.settings.setSetting(NOT_SAME, [...pairs]);
  }

  private async renameRule(payees: string[], name: string): Promise<Rule> {
    const ruleName = `Rename to ${name}`;
    const rules = await this.repository.rules.listRules();
    const existing = rules.find((rule) => rule.name === ruleName && rule.payee === name);
    const earlier = existing ? payeesIn(existing.query) : null;
    const all = [...new Set([...(earlier ?? []), ...payees])];
    const query =
      all.length === 1
        ? `payee = ${quoteValue(required(all[0]))}`
        : `payee in [${all.map((payee) => quoteValue(payee)).join(', ')}]`;
    return existing && earlier
      ? this.repository.rules.updateRule(existing.id, { query })
      : this.repository.rules.createRule(
          {
            name: ruleName,
            enabled: true,
            query,
            categoryId: null,
            transferAccountId: null,
            payee: name,
            memo: null,
          },
          { first: true },
        );
  }

  private async followRename(others: readonly string[], name: string): Promise<void> {
    const rules = await this.repository.rules.listRules();
    for (const rule of rules) {
      if (rule.payee === null || !others.includes(rule.payee)) {
        continue;
      }
      const isMade = rule.name === `Rename to ${rule.payee}`;
      await this.repository.rules.updateRule(rule.id, {
        payee: name,
        ...(isMade && { name: `Rename to ${name}` }),
      });
    }
  }

  private async renamePayees(payees: string[], name: string): Promise<number> {
    const { transactions, pendingTransactions } = schema;
    const renamed = await this.database
      .update(transactions)
      .set({ payee: name, bankPayee: FIRST_KNOWN_PAYEE })
      .where(inArray(transactions.payee, payees))
      .returning({ id: transactions.id });
    await this.database
      .update(pendingTransactions)
      .set({ payee: name })
      .where(inArray(pendingTransactions.payee, payees));
    return renamed.length;
  }

  private async mergeTags(payees: string[], name: string): Promise<void> {
    const tagged = await this.payeeTagMap();
    const tags = [
      ...new Set([name, ...payees].flatMap((payee) => tagged.get(payee) ?? [])),
    ].toSorted(inTextOrder);
    await this.database.delete(schema.payeeTags).where(inArray(schema.payeeTags.payee, payees));
    if (tags.length > 0) {
      await this.setPayeeTags({ payee: name, tags });
    }
  }
}
