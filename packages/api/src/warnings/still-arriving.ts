import type { PendingPayment } from '#src/repository/pending.ts';
import { describeUncategorised } from './describe.ts';
import type { Warning, WarningCard } from './types.ts';

interface WithoutNewPendingInput {
  warnings: Record<WarningCard, Warning>;
  alreadyKnown: readonly string[];
  pending: readonly PendingPayment[];
}

export function withoutNewPending({ warnings, alreadyKnown, pending }: WithoutNewPendingInput): Record<WarningCard, Warning> {
  const waiting = new Set(pending.map((payment) => payment.id));
  const keys = warnings.uncategorised.keys.filter((key) => !waiting.has(key) || alreadyKnown.includes(key));
  return { ...warnings, uncategorised: describeUncategorised(keys) };
}
