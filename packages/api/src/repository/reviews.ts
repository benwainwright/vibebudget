import {
  buildMonthReview,
  getMonthOf,
  groupBy,
  planTargetChanges,
  requirePresent,
  summariseTargetChanges,
  type Assignment,
  type BudgetInput,
  type IsoDate,
  type MonthReview,
  type ReviewChangesInput,
  type TargetChangeSummary,
} from '@budget/core';
import { ChangedElsewhereError } from '#src/errors.ts';
import type { Repository } from './repository.ts';

interface SaveReviewInput {
  input: ReviewChangesInput;
  today: IsoDate;
  now: Date;
}

interface ReviewData {
  budget: BudgetInput;
  review: MonthReview;
}

const ALREADY_REVIEWED = 'That month has already been reviewed';

function requireSuggested({ month, suggestions }: MonthReview, input: ReviewChangesInput): void {
  const suggested = new Set(suggestions.map(({ categoryId }) => categoryId));
  if (month !== input.month || input.changes.some(({ categoryId }) => !suggested.has(categoryId))) {
    throw new ChangedElsewhereError('The budget has changed since this review was opened');
  }
}

export class ReviewsStore {
  public constructor(private readonly repository: Repository) {}

  public async readReview(today: IsoDate): Promise<MonthReview> {
    const { review } = await this.readReviewData(today);
    return review;
  }

  public async previewReview(input: ReviewChangesInput, today: IsoDate): Promise<TargetChangeSummary> {
    const { budget, review } = await this.readReviewData(today);
    if (review.isReviewed) {
      throw new ChangedElsewhereError(ALREADY_REVIEWED);
    }
    requireSuggested(review, input);
    return summariseTargetChanges({ budget, changes: input.changes, today });
  }

  public async saveReview(saving: SaveReviewInput): Promise<void> {
    await this.repository.runAtOnce((repository) => repository.reviews.writeReview(saving));
  }

  private async writeReview({ input, today, now }: SaveReviewInput): Promise<void> {
    const { changes, canTakeFromLater } = input;
    if (!(await this.repository.settings.markReviewed(input.month))) {
      throw new ChangedElsewhereError(ALREADY_REVIEWED);
    }
    const { budget, review } = await this.readReviewData(today);
    requireSuggested(review, input);
    const { moves } = planTargetChanges({ budget, changes, today, canTakeFromLater });
    for (const { categoryId, amount } of changes) {
      const { rule } = requirePresent(review.suggestions.find((suggestion) => suggestion.categoryId === categoryId));
      await this.repository.targets.setTarget({ month: getMonthOf(today), categoryId, target: { ...rule, amount } });
    }
    await this.moveMoney(moves, now);
  }

  private async moveMoney(moves: readonly Assignment[], now: Date): Promise<void> {
    const { assignments, history } = this.repository;
    for (const { month, categoryId, amount } of moves) {
      await assignments.assign({ month, categoryId, amount: (await assignments.getAssigned(month, categoryId)) + amount });
    }
    const byMonth = groupBy(moves, ({ month }) => month);
    for (const [month, own] of byMonth) {
      const sides = own.map(({ categoryId, amount }) => [categoryId, amount] as const);
      await history.recordBudgetMove({ month, how: 'review', sides, now });
    }
  }

  private async readReviewData(today: IsoDate): Promise<ReviewData> {
    const { budget: budgets, schedules, settings } = this.repository;
    const [budget, recurring, reviewed] = await Promise.all([
      budgets.readBudgetInput(today),
      schedules.listRecurring(),
      settings.getReviewedMonth(),
    ]);
    return { budget, review: buildMonthReview({ budget, schedules: recurring, today, reviewed }) };
  }
}
