import type { MonthReview } from '@budget/core';
import { Card, Flex } from 'antd';
import { CardTitle } from '#src/components/core/CardTitle.tsx';
import { ConnectedButton } from '#src/components/core/ConnectedButton.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Outdated } from '#src/components/core/Outdated/Outdated.tsx';
import { Effect } from './Effect.tsx';
import styles from './ReviewForm.module.css';
import { SuggestionCard } from './SuggestionCard.tsx';
import { useReviewForm } from './useReviewForm.ts';

interface ReviewFormProperties {
  readonly review: MonthReview;
}

export function ReviewForm({ review }: ReviewFormProperties) {
  const { rows, choose, effect, error, isOutdated, isTakingFromLater, setIsTakingFromLater, isSaving, canSave, save, skip } =
    useReviewForm(review);
  return (
    <Flex vertical gap={16}>
      {rows.map((row) => (
        <SuggestionCard key={row.suggestion.categoryId} row={row} choose={choose} />
      ))}
      <Card size="small" title={<CardTitle>What this changes</CardTitle>} data-testid="review-effect">
        <div className={styles['effect']}>
          {error ? (
            <LoadFailed what="what this changes" error={error} />
          ) : (
            <Outdated isOutdated={isOutdated}>
              <Effect effect={effect} isTakingFromLater={isTakingFromLater} setIsTakingFromLater={setIsTakingFromLater} />
            </Outdated>
          )}
        </div>
      </Card>
      <Flex gap={8} wrap justify="flex-end">
        <ConnectedButton disabled={isSaving} onClick={skip}>
          Leave targets as they are
        </ConnectedButton>
        <ConnectedButton type="primary" disabled={!canSave} loading={isSaving} onClick={save}>
          Save changes
        </ConnectedButton>
      </Flex>
    </Flex>
  );
}
