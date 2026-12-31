import type { MonthReview } from '@budget/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { findLoadError } from '#src/lib/find-load-error.ts';
import { queries } from '#src/queries/queries.ts';
import { useSaveReview } from './useSaveReview.ts';
import { useTargetChoices } from './useTargetChoices.ts';

export function useReviewForm({ month, suggestions }: MonthReview) {
  const { rows, changes, isRight, choose } = useTargetChoices(suggestions);
  const [isTakingFromLater, setIsTakingFromLater] = useState(false);
  const { mutate, isPending: isSaving } = useSaveReview();
  const preview = useQuery({ ...queries.reviewPreview(month, changes), enabled: isRight });
  const effect = changes.length > 0 ? preview.data : undefined;
  const isCurrent = isRight && preview.isSuccess && !preview.isPlaceholderData;
  const canTakeFromLater = isTakingFromLater && effect !== undefined && effect.fromLater.length > 0;
  return {
    rows,
    choose,
    effect,
    error: isRight ? findLoadError(preview) : null,
    isOutdated: effect !== undefined && !isCurrent,
    isTakingFromLater: canTakeFromLater,
    setIsTakingFromLater,
    isSaving,
    canSave: isCurrent && !isSaving,
    save: () => {
      mutate({ month, changes, canTakeFromLater });
    },
    skip: () => {
      mutate({ month, changes: [], canTakeFromLater: false });
    },
  };
}
