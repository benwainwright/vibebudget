import {
  bulkDeleteSchema,
  bulkEditSchema,
  handEntrySchema,
  newTransactionSchema,
  pairPendingSchema,
  pairSchema,
  pendingCategorySchema,
  splitsSchema,
  transactionQuerySchema,
  updateTransactionSchema,
} from '@budget/core';
import type { Tool } from '#src/mcp/tool.ts';
import { idParameter } from '#src/routes/context.ts';
import { pendingParameter, pendingQuery } from '#src/routes/transactions/pending.ts';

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
    name: 'list_pending_payments',
    title: 'List pending payments',
    description: 'Payments Monzo has not settled yet, which do not count in the budget until they do.',
    method: 'GET',
    path: '/pending',
    query: pendingQuery,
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
    description: 'Settled bank transactions that could be the same as a typed-in one. id is the typed-in transaction.',
    method: 'GET',
    path: '/transactions/:id/pair-options',
    params: idParameter,
  },
  {
    name: 'list_pending_pair_options',
    title: 'Find pending payments that match a typed-in transaction',
    description: 'Pending payments that could be the same as a typed-in transaction. id is the typed-in transaction.',
    method: 'GET',
    path: '/transactions/:id/pending-options',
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
      'Change a transaction’s category, payee, note, tags or details; only what you pass changes. Category "income" is Ready to Assign, "transfer" needs transferAccountId, null is none. id is the transaction.',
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
    description: 'Delete a transaction. This cannot be undone. id is the transaction.',
    method: 'DELETE',
    path: '/transactions/:id',
    params: idParameter,
  },
  {
    name: 'delete_many_transactions',
    title: 'Delete many transactions at once',
    description: 'Delete every transaction in ids. This cannot be undone.',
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
    name: 'pair_transaction_with_pending',
    title: 'Pair a typed-in transaction with a pending payment',
    description: 'Say that a typed-in transaction and a pending payment are the same one. id is the typed-in transaction.',
    method: 'POST',
    path: '/transactions/:id/pair-pending',
    params: idParameter,
    body: pairPendingSchema,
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
    name: 'categorise_pending_payment',
    title: 'Choose a pending payment’s category',
    description: 'Choose the category a pending payment will have once it settles.',
    method: 'PUT',
    path: '/pending/:accountId/:importId',
    params: pendingParameter,
    body: pendingCategorySchema,
  },
  {
    name: 'settle_pending_payment',
    title: 'Count a pending payment now',
    description: 'Treat a pending payment as settled without waiting for Monzo.',
    method: 'POST',
    path: '/pending/:accountId/:importId/settle',
    params: pendingParameter,
  },
];

export const TRANSACTION_TOOLS: Tool[] = [...READING_TOOLS, ...EDITING_TOOLS, ...BANK_MATCHING_TOOLS];
