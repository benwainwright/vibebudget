import type { Transaction } from '@budget/core';

export const transferPlaces = (
  transfers: readonly Transaction[],
  accountName: ReadonlyMap<string, string>,
): string[] => [
  ...new Set(
    transfers.flatMap(({ transferAccountId }) => accountName.get(transferAccountId ?? '') ?? []),
  ),
];
