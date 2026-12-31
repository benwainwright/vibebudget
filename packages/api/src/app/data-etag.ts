import type * as schema from '#src/db/schema.ts';
import type { Repository } from '#src/repository/repository.ts';
import { declareEtag } from './answer-not-modified.ts';

type Table = (typeof schema)[keyof typeof schema]['_']['name'];
type Source = Table | 'payees-not-same' | 'dismissedScheduleSuggestions' | 'dashboard' | 'notifications';

export const SCHEDULES = ['recurring_transactions', 'payment_changes'] as const;
export const PAYMENTS = [...SCHEDULES, 'transactions', 'settled_payments'] as const;
export const LEDGER = ['transactions', 'transaction_splits', 'accounts'] as const;
export const BUDGET = [
  ...LEDGER,
  'withdrawal_categories',
  'assignments',
  'category_groups',
  'categories',
  'category_targets',
  'target_snoozes',
  'given_up',
] as const;
export const MONTH = [...BUDGET, ...SCHEDULES, 'settled_payments'] as const;
export const PAYEES = ['transactions', 'payee_tags', 'rules'] as const;

export function declareDataEtag(repository: Repository, { sources, today }: { sources: readonly Source[]; today?: () => string }) {
  return declareEtag(async () => [today?.(), await repository.copies.listRevisions(sources)]);
}
