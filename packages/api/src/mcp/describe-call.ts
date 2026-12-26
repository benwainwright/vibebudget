import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, formatMoney, required } from '@budget/core';
import { attempt } from '#src/attempt.ts';
import type { Repository } from '#src/repository/repository.ts';
import type { Tool } from './tool.ts';
import type { ToolArguments } from './tool-input.ts';

type Names = Map<string, string>;
type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

const MONEY = new Set(['amount', 'startingBalance', 'keepInAccount', 'potMinimums']);
const TRANSACTION_IDS = new Set(['id', 'ids', 'transactionId', 'bankTransactionId']);
const LISTED = 10;
const LONGEST_TEXT = 200;

async function savedNames(repository: Repository): Promise<Names> {
  const [accounts, categories, groups, rules, schedules] = await Promise.all([
    repository.accounts.listAccounts(),
    repository.categories.listCategories(),
    repository.categories.listGroups(),
    repository.rules.listRules(),
    repository.schedules.listRecurring(),
  ]);
  const pots = accounts.filter(({ pot }) => pot !== null).map(({ pot, name }) => ({ id: required(pot).potId, name }));
  return new Map([
    [INCOME_CATEGORY_ID, 'Ready to Assign'],
    [TRANSFER_CATEGORY_ID, 'Transfer'],
    ...[...accounts, ...categories, ...groups, ...rules, ...schedules, ...pots].map(({ id, name }) => [id, name] as const),
  ]);
}

const transactionName = (repository: Repository, id: string): Promise<string | null> =>
  attempt(
    async () => {
      const { payee, amount, date } = await repository.transactions.getTransaction(id);
      return `${payee} ${formatMoney({ amount })} on ${date}`;
    },
    () => null,
  );

async function addTransactionNames({ repository, names, args }: { repository: Repository; names: Names; args: ToolArguments }) {
  const ids = Object.entries(args)
    .filter(([key]) => TRANSACTION_IDS.has(key))
    .flatMap(([, value]) => value as string | string[])
    .filter((id) => !names.has(id))
    .slice(0, LISTED);
  for (const id of ids) {
    names.set(id, (await transactionName(repository, id)) ?? id);
  }
}

const asWords = (key: string): string =>
  key === 'id' ? 'which' : key.replaceAll(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`).replace(/ ids?$/, '');

const shortened = (text: string): string => (text.length > LONGEST_TEXT ? `${text.slice(0, LONGEST_TEXT)}…` : text);

function listed(parts: readonly string[]): string {
  const more = parts.length - LISTED;
  return [...parts.slice(0, LISTED), ...(more > 0 ? [`${String(more)} more`] : [])].join(', ');
}

interface Said {
  value: Json;
  names: Names;
  isMoney: boolean;
}

function inWords({ value, names, isMoney }: Said): string {
  if (Array.isArray(value)) {
    return value.length === 0 ? 'nothing' : listed(value.map((part) => inWords({ value: part, names, isMoney })));
  }
  if (typeof value === 'object' && value !== null) {
    return `(${listed(entriesInWords({ values: value, names, isMoney }))})`;
  }
  if (typeof value === 'number' && isMoney) {
    return formatMoney({ amount: value });
  }
  return value === null ? 'none' : shortened(names.get(String(value)) ?? String(value));
}

const entriesInWords = ({ values, names, isMoney }: { values: Record<string, Json>; names: Names; isMoney: boolean }): string[] =>
  Object.entries(values).map(([key, value]) => {
    const words = inWords({ value, names, isMoney: isMoney || MONEY.has(key) });
    return `${names.get(key) ?? asWords(key)}: ${words}`;
  });

interface DescribeCallInput {
  repository: Repository;
  tool: Tool;
  args: ToolArguments;
}

export async function describeCall({ repository, tool, args }: DescribeCallInput): Promise<string> {
  const names = await savedNames(repository);
  await addTransactionNames({ repository, names, args });
  const details = entriesInWords({ values: args as Record<string, Json>, names, isMoney: false });
  return `${tool.title}? ${details.join('; ')}`.trim();
}
