import { hasText } from '@budget/core';
import type { usePots } from '#src/queries/use-queries.ts';

export type PotStatus = NonNullable<ReturnType<typeof usePots>['data']>;

export function findPotProblem(status: PotStatus): string | null {
  if (hasText(status.error)) {
    return 'Couldn’t load pots';
  }
  return status.pots.length === 0 ? 'No pots found' : null;
}
