import type { BulkResult } from '@budget/core';
import { notifySuccess, notifyError } from '../../../notify/notify.ts';
import { plural } from './plural.ts';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { schedulePotSync } from '../../../pot-sync/schedule-pot-sync.ts';
import { IMPORTED_DATA } from '../../../queries/imported-data.ts';

function report(done: string, { changed, skipped }: BulkResult) {
  const reasons = [...new Set(skipped.map((skip) => skip.reason))];
  notifySuccess(
    `${done} ${plural(changed)}` + (skipped.length > 0 ? `; left ${String(skipped.length)} as they were: ${reasons.join(' ')}` : ''),
  );
}

export function useBulk<TInput>({
  mutationFn,
  done,
  onDone,
}: {
  mutationFn: (input: TInput) => Promise<BulkResult>;
  done: string;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (result) => {
      report(done, result);
      onDone();
    },
    onError: notifyError,
    onSettled: () => {
      schedulePotSync(queryClient);
      return Promise.all([...IMPORTED_DATA, ['tags']].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}
