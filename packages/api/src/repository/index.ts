import { ScenarioStore } from './scenarios.ts';

export type { HistoryRow } from './history.ts';
export { ACCESS_TOKEN_PREFIX, accessTokenPerson } from './access-tokens.ts';

export {
  type BankLink,
  type NewBankLink,
  type ImportedTransaction,
  type TransactionFilter,
  type TagCount,
  type TransactionPage,
  STARTING_BALANCE_ID,
  type PotTransferRecord,
  type PendingKey,
  type TransactionLinks,
  type LinkedAccount,
  type PotAccountRow,
  type NewLinkedAccount,
  type TransactionOrder,
} from './shared.ts';

/**
 * All reads and writes of budget data go through here. Each part of it is a
 * store of its own, each building on the ones before: shared helpers in
 * splits, then categories, accounts, pending payments, transactions, ones
 * typed in, imports, schedules, rules, settings, access tokens, history and
 * scenarios.
 */
export class Repository extends ScenarioStore {}
