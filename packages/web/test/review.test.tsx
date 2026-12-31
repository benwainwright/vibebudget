import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { formatMonth } from '@budget/core';
import { mockApi, renderApp } from './support/harness.tsx';
import { EFFECT, FOOD, REVIEW, SHORT } from './support/review.ts';

const NOVEMBER = formatMonth('2026-11');
const HOME = { 'GET /api/settings/dashboard': { order: ['review'], hidden: [], categories: [] } };

const setup = (routes: Record<string, unknown> = {}) => {
  let isReviewed = false;
  const api = mockApi({
    ...HOME,
    'GET /api/review': () => ({ ...REVIEW, isReviewed }),
    'POST /api/review/preview': EFFECT,
    'POST /api/review': () => {
      isReviewed = true;
      return { ok: true };
    },
    ...routes,
  });
  return { api, ...renderApp('/review') };
};

const pick = (name: string) => screen.findByRole('checkbox', { name: `Change this target for ${name}` });
const effect = () => screen.getByTestId('review-effect');
const save = () => screen.getByRole('button', { name: 'Save changes' });
const takeFromLater = () => screen.findByRole('switch', { name: 'Take what’s missing from later months' });

describe('the monthly review', () => {
  it('says what came in and went out, and why each target doesn’t fit', async () => {
    setup();
    expect(await screen.findByRole('heading', { level: 1, name: `Review ${NOVEMBER}` })).toBeInTheDocument();
    expect(await screen.findByTestId('review-totals')).toHaveTextContent('£2,450.00 came in and £1,983.40 went out.');
    const food = screen.getByTestId('review-Groceries');
    expect(food).toHaveTextContent('Its target is £250.00 by the last day of each month. You spent more than this in most');
    expect(food).toHaveTextContent(/£298\.00.*£342\.50.*£311\.20/);
    expect(within(food).getByLabelText('New target a month for Groceries')).toHaveValue('315.00');
    const fun = screen.getByTestId('review-Fun');
    expect(fun).toHaveTextContent('Its target is £30.00 every Friday. You didn’t come close to this');
    expect(within(fun).getByLabelText('New target a week for Fun')).toBeDisabled();
    expect(effect()).toHaveTextContent('Choose a target to change');
    expect(save()).toBeDisabled();
  });

  it('shows what the chosen changes do, saves them, and goes back to a home page with nothing to review', async () => {
    const { api, user } = setup();
    await user.click(await pick('Groceries'));
    const amount = screen.getByLabelText('New target a month for Groceries');
    await user.clear(amount);
    await user.type(amount, '300');
    await waitFor(() => {
      expect(save()).toBeEnabled();
    });
    expect(effect()).toHaveTextContent(`Assigns £65.00 more in ${formatMonth('2026-12')}.`);
    expect(effect()).toHaveTextContent('Every month you’ve already funded stays funded.');
    expect(await takeFromLater()).toBeDisabled();
    await user.click(save());
    expect(await screen.findByText(`Reviewed ${NOVEMBER}`)).toBeInTheDocument();
    expect(api.bodies('POST', '/api/review')).toEqual([
      { month: '2026-11', changes: [{ categoryId: 'food', amount: 30_000 }], canTakeFromLater: false },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    expect(screen.queryByTestId('month-review')).not.toBeInTheDocument();
  });

  it('takes what’s missing from later months only when told to', async () => {
    const { api, user } = setup({ 'POST /api/review/preview': SHORT });
    await user.click(await pick('Groceries'));
    const taking = await takeFromLater();
    expect(effect()).toHaveTextContent(
      'Ready to Assign is £50.00 short of keeping every funded month funded. £50.00 is left for auto budget.',
    );
    expect(effect()).toHaveTextContent('Moves £50.00 out of other categories in');
    await user.click(taking);
    expect(effect()).not.toHaveTextContent('left for auto budget');
    await waitFor(() => {
      expect(save()).toBeEnabled();
    });
    await user.click(save());
    await waitFor(() => {
      expect(api.bodies('POST', '/api/review')).toMatchObject([{ canTakeFromLater: true }]);
    });
  });

  it('asks for an amount before saving', async () => {
    const { api, user } = setup();
    await user.click(await pick('Groceries'));
    await user.clear(screen.getByLabelText('New target a month for Groceries'));
    expect(await screen.findByText('Enter an amount, like 12.50')).toBeInTheDocument();
    expect(save()).toBeDisabled();
    expect(api.bodies('POST', '/api/review')).toEqual([]);
  });

  it('can’t save changes it couldn’t work out', async () => {
    const { user } = setup({ 'POST /api/review/preview': { status: 409, body: { error: 'The budget has changed' } } });
    await user.click(await pick('Fun'));
    expect(await within(effect()).findByText('Couldn’t load what this changes')).toBeInTheDocument();
    expect(save()).toBeDisabled();
  });

  it('can leave every target as it is', async () => {
    const { api, user } = setup();
    await user.click(await pick('Groceries'));
    await user.click(screen.getByRole('button', { name: 'Leave targets as they are' }));
    await waitFor(() => {
      expect(api.bodies('POST', '/api/review')).toEqual([{ month: '2026-11', changes: [], canTakeFromLater: false }]);
    });
    expect(await screen.findByText(`Reviewed ${NOVEMBER}`)).toBeInTheDocument();
  });

  it('stays open and says why when the review is refused', async () => {
    const { user } = setup({ 'POST /api/review': { status: 409, body: { error: 'That month has already been reviewed' } } });
    await user.click(await screen.findByRole('button', { name: 'Leave targets as they are' }));
    expect(await screen.findByText('That month has already been reviewed')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: `Review ${NOVEMBER}` })).toBeInTheDocument();
  });

  it('says when there’s nothing to change, or it’s been done', async () => {
    const { unmount } = setup({ 'GET /api/review': { ...REVIEW, suggestions: [] } });
    expect(await screen.findByText('Your targets fit what you’ve been spending.')).toBeInTheDocument();
    unmount();
    setup({ 'GET /api/review': { ...REVIEW, isReviewed: true } });
    expect(await screen.findByText(`You’ve reviewed ${NOVEMBER}.`)).toBeInTheDocument();
  });
});

describe('the Monthly review card', () => {
  it('counts the targets that don’t fit and links to the review', async () => {
    mockApi({ ...HOME, 'GET /api/review': REVIEW });
    renderApp('/');
    const card = await screen.findByTestId('month-review');
    expect(card).toHaveTextContent('2 targets don’t fit what you’ve been spending.');
    expect(within(card).getByRole('link', { name: `Review ${NOVEMBER}` })).toHaveAttribute('href', '/review');
  });

  it('speaks of one target as one', async () => {
    mockApi({ ...HOME, 'GET /api/review': { ...REVIEW, suggestions: [FOOD] } });
    renderApp('/');
    expect(await screen.findByTestId('month-review')).toHaveTextContent('1 target doesn’t fit what you’ve been spending.');
  });
});
