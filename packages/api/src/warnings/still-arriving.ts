import { isPendingToCategorise } from '#src/repository/to-categorise.ts';
import { uncategorisedWarning } from './describe.ts';
import type { Warning, WarningCard } from './types.ts';

export function withoutNewPending(warnings: Record<WarningCard, Warning>, alreadyKnown: readonly string[]): Record<WarningCard, Warning> {
  const keys = warnings.uncategorised.keys.filter((key) => !isPendingToCategorise(key) || alreadyKnown.includes(key));
  return { ...warnings, uncategorised: uncategorisedWarning(keys) };
}
