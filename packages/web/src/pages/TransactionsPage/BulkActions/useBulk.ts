import type { KeptNote } from '#src/offline/keep-for-later.ts';
import type { BulkResult } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { notifySuccess } from '#src/notify/notify.ts';
import { IMPORTED_DATA } from '#src/queries/imported-data.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { plural } from './plural.ts';

function report(done: string, { changed, skipped }: BulkResult) {
  const reasons = [...new Set(skipped.map((skip) => skip.reason))];
  notifySuccess(
    `${done} ${plural(changed)}` +
      (skipped.length > 0
        ? `; left ${String(skipped.length)} as they were: ${reasons.join(' ')}`
        : ''),
  );
}

interface BulkInput<TInput> {
  readonly mutationFn: (input: TInput) => Promise<BulkResult>;
  readonly done: string;
  readonly kept: (input: TInput) => KeptNote;
  readonly update: (queryClient: QueryClient, input: TInput) => void;
}

export function useBulk<TInput>({ mutationFn, done, kept, update }: BulkInput<TInput>) {
  return useOptimistic({
    mutationFn: async (input: TInput) => {
      const result = await mutationFn(input);
      report(done, result);
      return result;
    },
    affects: [...IMPORTED_DATA, ['tags']],
    kept,
    update,
  });
}
