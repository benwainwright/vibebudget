import { formatMonth, type MonthReview, type ReviewChangesInput } from '@budget/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { notifyError, notifySuccess } from '#src/notify/notify.ts';
import { requestPotSync } from '#src/pot-sync/schedule-pot-sync.ts';
import { queries } from '#src/queries/queries.ts';

const REVIEW_CHANGES = [['review'], ['review-preview'], ['budget'], ['dashboard'], ['history']];

export function useSaveReview() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: (input: ReviewChangesInput) => unwrap(client.review.$post({ json: input })),
    onSuccess: (_answer, { month }) => {
      queryClient.setQueryData<MonthReview>(queries.review().queryKey, (review) => review && { ...review, isReviewed: true });
      requestPotSync(queryClient);
      notifySuccess(`Reviewed ${formatMonth(month)}`);
      void navigate('/');
    },
    onError: notifyError,
    onSettled: () => Promise.all(REVIEW_CHANGES.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}
