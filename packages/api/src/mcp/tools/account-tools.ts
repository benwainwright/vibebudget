import {
  completeBankLinkSchema,
  newAccountSchema,
  potSettingsSchema,
  potSpendingSchema,
  startBankLinkSchema,
  updateAccountSchema,
} from '@budget/core';
import { ASKS, type Tool } from '#src/mcp/tool.ts';
import { statementQuery } from '#src/routes/accounts/sync.ts';
import { idParameter } from '#src/routes/context.ts';

const LEDGER_TOOLS: Tool[] = [
  {
    name: 'list_accounts',
    title: 'List accounts',
    description: 'Every account and Monzo pot, with its balance, whether it is in the budget, and whether it is linked to Monzo.',
    method: 'GET',
    path: '/accounts',
  },
  {
    name: 'create_account',
    title: 'Add an account',
    description: 'Add an account kept by hand, such as cash or a pension. Accounts at Monzo come from linking it instead.',
    method: 'POST',
    path: '/accounts',
    body: newAccountSchema,
  },
  {
    name: 'update_account',
    title: 'Change an account',
    description: 'Rename, close or hide an account, or take it in or out of the budget. id is the account.',
    method: 'PATCH',
    path: '/accounts/:id',
    params: idParameter,
    body: updateAccountSchema,
  },
  {
    name: 'delete_account',
    title: 'Delete an account',
    description: 'Delete an account and every transaction in it. This cannot be undone. id is the account.',
    method: 'DELETE',
    path: '/accounts/:id',
    params: idParameter,
  },
  {
    name: 'reconcile_account',
    title: 'Reconcile an account',
    description: 'Make a linked account’s balance match what Monzo says, by adding an adjustment. id is the account.',
    method: 'POST',
    path: '/accounts/:id/reconcile',
    params: idParameter,
  },
  {
    name: 'fill_account_from_statement',
    title: 'Fill an account from a Monzo statement',
    description:
      'Add transactions missing from an account, from the CSV text of a Monzo export. id is the account. potMoves "true" also adds moves to and from pots.',
    method: 'POST',
    path: '/accounts/:id/statement',
    params: idParameter,
    query: statementQuery,
    upload: 'csv',
  },
];

const BANK_TOOLS: Tool[] = [
  {
    name: 'get_bank_status',
    title: 'See whether Monzo can be linked',
    description: 'Whether this app has what it needs to link Monzo.',
    method: 'GET',
    path: '/bank/status',
  },
  {
    name: 'start_bank_link',
    title: 'Start linking Monzo',
    description:
      'Get a link for the person to open and approve in Monzo. redirectOrigin is this app’s own address. Monzo then sends them to the app, which finishes linking.',
    method: 'POST',
    path: '/bank/links',
    body: startBankLinkSchema,
    asks: ASKS.never,
  },
  {
    name: 'complete_bank_link',
    title: 'Finish linking Monzo',
    description:
      'Finish a link once the person has approved it in the Monzo app. id is the link’s reference and code is what Monzo sent back.',
    method: 'POST',
    path: '/bank/links/:id/complete',
    params: idParameter,
    body: completeBankLinkSchema,
  },
  {
    name: 'unlink_account',
    title: 'Unlink an account from Monzo',
    description: 'Stop an account syncing with Monzo, keeping its transactions. id is the account.',
    method: 'POST',
    path: '/accounts/:id/unlink',
    params: idParameter,
  },
  {
    name: 'sync_all_accounts',
    title: 'Sync every account with Monzo',
    description: 'Bring in what is new at Monzo. Income arriving can set off auto budget, if that is switched on.',
    method: 'POST',
    path: '/bank/sync',
    movesMoneyNow: true,
  },
  {
    name: 'sync_account',
    title: 'Sync one account with Monzo',
    description:
      'Bring in what is new for one account. Income arriving can set off auto budget, if that is switched on. id is the account.',
    method: 'POST',
    path: '/accounts/:id/sync',
    params: idParameter,
    movesMoneyNow: true,
  },
  {
    name: 'list_bank_webhooks',
    title: 'See Monzo’s live updates',
    description: 'Whether Monzo is telling this app about payments as they happen, for each account.',
    method: 'GET',
    path: '/bank/webhooks',
  },
  {
    name: 'check_bank_webhooks',
    title: 'Set up Monzo’s live updates again',
    description: 'Check that Monzo will tell this app about payments as they happen, and set that up again if not.',
    method: 'POST',
    path: '/bank/webhooks/check',
    asks: ASKS.never,
  },
];

const POT_TOOLS: Tool[] = [
  {
    name: 'get_pots_status',
    title: 'See what pots would move',
    description: 'How pots follow the budget: the settings, each pot’s balance and target, the transfers due, and recent ones.',
    method: 'GET',
    path: '/pots',
  },
  {
    name: 'list_pots',
    title: 'List Monzo pots',
    description: 'Every pot at Monzo, by account.',
    method: 'GET',
    path: '/pots/all',
  },
  {
    name: 'update_pot_settings',
    title: 'Change how pots follow the budget',
    description: 'Switch moving money between pots on or off (enabled), and choose the pots and limits it uses.',
    method: 'PATCH',
    path: '/pots/settings',
    body: potSettingsSchema,
    asks: ASKS.always,
  },
  {
    name: 'set_pot_spent_on',
    title: 'Count money put in a pot as spent',
    description: 'Treat money put in a pot as spending in a category, or as a transfer again with null. id is the pot’s account.',
    method: 'PUT',
    path: '/accounts/:id/spent-on',
    params: idParameter,
    body: potSpendingSchema,
  },
  {
    name: 'import_pot_payments',
    title: 'Bring in payments made from pots',
    description: 'Fetch card payments made straight from a Monzo pot.',
    method: 'POST',
    path: '/pots/payments',
  },
  {
    name: 'move_pots_to_match_budget',
    title: 'Move money between pots to match the budget',
    description: 'Make the transfers get_pots_status shows as due, at Monzo, now. Does nothing while moving money is switched off.',
    method: 'POST',
    path: '/pots/sync',
    movesMoneyNow: true,
    showsTransfersDue: true,
  },
];

export const ACCOUNT_TOOLS: Tool[] = [...LEDGER_TOOLS, ...BANK_TOOLS, ...POT_TOOLS];
