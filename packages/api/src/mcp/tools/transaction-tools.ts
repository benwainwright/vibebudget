import {
  bulkDeleteSchema,
  bulkEditSchema,
  handEntrySchema,
  newTransactionSchema,
  pairSchema,
  splitsSchema,
  transactionQuerySchema,
  updateTransactionSchema,
} from '@budget/core';
import type { Tool } from '#src/mcp/tool.ts';
import { idParameter } from '#src/routes/context.ts';

const READING_TOOLS: Tool[] = [
  {
    name: 'search_transactions',
    title: 'Search transactions',
    description:
      'Find transactions, newest first. q takes the query language, such as payee ~ tesco and date >= 2026-12-01. For the next page, pass nextCursor as cursor.',
    method: 'GET',
    path: '/transactions',
    query: transactionQuerySchema,
  },
  {
    name: 'explain_transaction_category',
    title: 'Explain a transaction’s category',
    description:
      'Why a transaction has the category it has: by hand, a schedule, a rule or its payee. rename says what the bank called the payee and which rule renamed it. id is the transaction.',
    method: 'GET',
    path: '/transactions/:id/category-explanation',
    params: idParameter,
  },
  {
    name: 'list_transactions_awaiting_bank',
    title: 'List typed-in transactions waiting for the bank',
    description: 'Transactions typed in for a linked account that the bank has not sent yet.',
    method: 'GET',
    path: '/transactions/awaiting',
  },
  {
    name: 'list_pair_options',
    title: 'Find bank transactions that match a typed-in one',
    description: 'Bank transactions, settled or pending, that could be the same as a typed-in one. id is the typed-in transaction.',
    method: 'GET',
    path: '/transactions/:id/pair-options',
    params: idParameter,
  },
];

const EDITING_TOOLS: Tool[] = [
  {
    name: 'create_transaction',
    title: 'Add a transaction',
    description: 'Add a transaction to an account kept by hand. For an account linked to Monzo, use create_transaction_awaiting_bank.',
    method: 'POST',
    path: '/transactions',
    body: newTransactionSchema,
  },
  {
    name: 'update_transaction',
    title: 'Change a transaction',
    description:
      'Change a transaction’s category, payee, note, tags or details; only what you pass changes. Category "income" is Ready to Assign, "transfer" needs transferAccountId, null is none. The amount and date can’t change in an account linked to Monzo, unless the transaction is still waiting for the bank. id is the transaction.',
    method: 'PATCH',
    path: '/transactions/:id',
    params: idParameter,
    body: updateTransactionSchema,
  },
  {
    name: 'split_transaction',
    title: 'Split a transaction',
    description:
      'Split a transaction across categories. The parts add up to its amount, and an empty list joins it up again. id is the transaction.',
    method: 'PUT',
    path: '/transactions/:id/splits',
    params: idParameter,
    body: splitsSchema,
  },
  {
    name: 'update_many_transactions',
    title: 'Change many transactions at once',
    description: 'Give every transaction in ids the same category, payee, memo or tags. An empty memo clears it.',
    method: 'POST',
    path: '/transactions/bulk',
    body: bulkEditSchema,
  },
  {
    name: 'delete_transaction',
    title: 'Delete a transaction',
    description:
      'Delete a transaction. This cannot be undone. One in an account linked to Monzo can’t be deleted, unless it is still waiting for the bank. id is the transaction.',
    method: 'DELETE',
    path: '/transactions/:id',
    params: idParameter,
  },
  {
    name: 'delete_many_transactions',
    title: 'Delete many transactions at once',
    description:
      'Delete every transaction in ids. This cannot be undone. Those in accounts linked to Monzo are skipped, unless they are still waiting for the bank.',
    method: 'POST',
    path: '/transactions/bulk-delete',
    body: bulkDeleteSchema,
  },
];

const BANK_MATCHING_TOOLS: Tool[] = [
  {
    name: 'create_transaction_awaiting_bank',
    title: 'Type in a payment before the bank sends it',
    description:
      'Add a payment to a linked account now, with any note and tags. It pairs with the bank’s own transaction when that arrives, moving to the pot it was paid from if that wasn’t this account. A transfer can only be typed in for an account that isn’t linked.',
    method: 'POST',
    path: '/transactions/by-hand',
    body: handEntrySchema,
  },
  {
    name: 'pair_transaction_with_bank',
    title: 'Pair a typed-in transaction with the bank’s',
    description: 'Say that a typed-in transaction and a bank transaction are the same one. id is the typed-in transaction.',
    method: 'POST',
    path: '/transactions/:id/pair',
    params: idParameter,
    body: pairSchema,
  },
  {
    name: 'keep_transaction_without_bank',
    title: 'Keep a typed-in transaction as it is',
    description: 'Stop waiting for the bank to send a typed-in transaction. id is the transaction.',
    method: 'POST',
    path: '/transactions/:id/keep',
    params: idParameter,
  },
  {
    name: 'settle_pending_payment',
    title: 'Settle a pending payment',
    description:
      'Take the pending mark off a payment without waiting for Monzo. It counts in the budget either way. id is the transaction.',
    method: 'POST',
    path: '/transactions/:id/settle',
    params: idParameter,
  },
];

export const TRANSACTION_TOOLS: Tool[] = [...READING_TOOLS, ...EDITING_TOOLS, ...BANK_MATCHING_TOOLS];
