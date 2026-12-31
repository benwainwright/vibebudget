import { addMonths, formatMonth, getCurrentMonth, type MonthReview, type TargetChangeSummary } from '@budget/core';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { act } from 'react';
import { useReviewCard } from '#src/pages/DashboardPage/ReviewCard/useReviewCard.ts';
import { describeEffect, describeFromLater, describeShort } from '#src/pages/ReviewPage/ReviewForm/describe-review.ts';
import { useReviewForm } from '#src/pages/ReviewPage/ReviewForm/useReviewForm.ts';
import { useSaveReview } from '#src/pages/ReviewPage/ReviewForm/useSaveReview.ts';
import { useTargetChoices } from '#src/pages/ReviewPage/ReviewForm/useTargetChoices.ts';
import { useReviewPage } from '#src/pages/ReviewPage/useReviewPage.ts';
import { queries } from '#src/queries/queries.ts';
import { EFFECT, FOOD, FUN, REVIEW, SHORT } from '#test/support/review.ts';
import { runHook } from '#test/support/run-hook.tsx';

const answer = (review: MonthReview) => ({ routes: { 'GET /api/review': review } });

const DONE: { state: string; review: MonthReview }[] = [
  { state: 'a month that’s been reviewed', review: { ...REVIEW, isReviewed: true } },
  { state: 'targets that all fit', review: { ...REVIEW, suggestions: [] } },
];

describe('useReviewPage', () => {
  it('names last month until the review arrives, then has what’s left to do', async () => {
    const hook = runHook(useReviewPage, answer(REVIEW));
    const lastMonth = addMonths(getCurrentMonth(), -1);
    expect(hook.current()).toMatchObject({ monthName: formatMonth(lastMonth), toDo: null, isPending: true });
    await waitFor(() => {
      expect(hook.current().toDo).toEqual(REVIEW);
    });
    expect(hook.current().monthName).toBe(formatMonth('2026-11'));
  });

  it.each(DONE)('has nothing to do with $state', async ({ review }) => {
    const hook = runHook(useReviewPage, answer(review));
    await waitFor(() => {
      expect(hook.current().review).toBeDefined();
    });
    expect(hook.current().toDo).toBeNull();
  });
});

describe('useReviewCard', () => {
  it('has something to say only when a review is waiting', async () => {
    const hook = runHook(useReviewCard, answer(REVIEW));
    expect(hook.current()).toBeNull();
    await waitFor(() => {
      expect(hook.current()).toEqual({ monthName: formatMonth('2026-11'), what: '2 targets don’t' });
    });
  });
});

describe('useTargetChoices', () => {
  it('changes only the targets that are picked, once each has an amount', () => {
    const { result } = renderHook(() => useTargetChoices([FOOD, FUN]));
    expect(result.current).toMatchObject({ changes: [], isRight: false });
    act(() => {
      result.current.choose('food', { isPicked: true, text: '300' });
    });
    expect(result.current).toMatchObject({ changes: [{ categoryId: 'food', amount: 30_000 }], isRight: true });
    act(() => {
      result.current.choose('fun', { isPicked: true, text: 'lots' });
    });
    expect(result.current.isRight).toBe(false);
    expect(result.current.rows.map(({ isWrong }) => isWrong)).toEqual([false, true]);
    act(() => {
      result.current.choose('fun', { isPicked: false, text: 'lots' });
    });
    expect(result.current.isRight).toBe(true);
  });
});

describe('useReviewForm', () => {
  it('can’t save until what it shows matches what’s chosen', async () => {
    const second = Promise.withResolvers<TargetChangeSummary>();
    const replies = [SHORT, second.promise];
    const hook = runHook(() => useReviewForm(REVIEW), { routes: { 'POST /api/review/preview': () => replies.shift() } });
    await hook.act(({ choose }) => {
      choose('food', { isPicked: true, text: '300' });
    });
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ canSave: true, isOutdated: false, effect: SHORT });
    });
    await hook.act(({ setIsTakingFromLater }) => {
      setIsTakingFromLater(true);
    });
    expect(hook.current().isTakingFromLater).toBe(true);
    await hook.act(({ choose }) => {
      choose('food', { isPicked: true, text: '310' });
    });
    expect(hook.current()).toMatchObject({ canSave: false, isOutdated: true, effect: SHORT });
    second.resolve(EFFECT);
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ canSave: true, isOutdated: false, effect: EFFECT, isTakingFromLater: false });
    });
  });
});

describe('useSaveReview', () => {
  it('marks the review done and goes home', async () => {
    const hook = runHook(useSaveReview, { path: '/review', routes: { 'POST /api/review': { ok: true } } });
    hook.queryClient.setQueryData(queries.review().queryKey, REVIEW);
    await hook.act(({ mutateAsync }) => mutateAsync({ month: '2026-11', changes: [], canTakeFromLater: false }));
    expect(hook.queryClient.getQueryData(queries.review().queryKey)).toEqual({ ...REVIEW, isReviewed: true });
    expect(hook.address()).toBe('/');
  });
});

describe('describing what a review changes', () => {
  const [december, january] = [formatMonth('2026-12'), formatMonth('2027-01')];

  it('gives the months money goes to and comes from', () => {
    const months = [
      { month: '2026-12', added: 100, takenBack: 300 },
      { month: '2027-01', added: 200, takenBack: 0 },
    ];
    expect(describeEffect({ months })).toEqual([
      `Assigns £3.00 more in ${december} to ${january}.`,
      `Puts £3.00 back in Ready to Assign from ${december}.`,
    ]);
    expect(describeEffect({ months: [{ month: '2026-12', added: 0, takenBack: 300 }] })).toEqual([
      `Puts £3.00 back in Ready to Assign from ${december}.`,
    ]);
    expect(describeEffect({ months: [] })).toEqual(['What’s already assigned stays as it is.']);
  });

  it('says what’s still missing once later months have given what they can', () => {
    const missing = 'Ready to Assign is £50.00 short of keeping every funded month funded.';
    const partly = { short: 5000, fromLater: [{ month: '2027-01', amount: 2000 }] };
    expect(describeShort(partly, false)).toBe(`${missing} £50.00 is left for auto budget.`);
    expect(describeShort(partly, true)).toBe(`${missing} £30.00 is left for auto budget.`);
    expect(describeShort(SHORT, true)).toBe(missing);
    expect(describeShort(EFFECT, false)).toBe('Every month you’ve already funded stays funded.');
  });

  it('says what later months would give', () => {
    expect(describeFromLater(SHORT)).toBe(`Moves £50.00 out of other categories in ${january}.`);
    expect(describeFromLater(EFFECT)).toBe('For when Ready to Assign is short and later months have money to give.');
  });
});
