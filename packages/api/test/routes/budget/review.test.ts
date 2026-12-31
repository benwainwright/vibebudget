import { listLinesOf } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { testApp } from '#test/support/app-fixtures.ts';

const [NOVEMBER, DECEMBER, JANUARY] = ['2026-11', '2026-12', '2027-01'] as const;
const SPENT_IN = ['2026-09', '2026-10', NOVEMBER];
const PLENTY = 300_000;
const ALL_ASSIGNED = 71_000;

interface Assigned {
  month: string;
  id: string;
  amount: number;
}

const assign = ({ month, id, amount }: Assigned) => testApp.call('PUT', `/budget/${month}/categories/${id}`, { amount });

async function seedReview(startingBalance = PLENTY) {
  const { call } = testApp;
  const group = await call.body('POST', '/groups', { name: 'Fun' });
  const games = await call.body('POST', '/categories', { groupId: group.id, name: 'Games' });
  const gifts = await call.body('POST', '/categories', { groupId: group.id, name: 'Gifts' });
  const account = await call.body('POST', '/accounts', { name: 'Current', type: 'current', startingBalance, startingDate: '2026-08-01' });
  await call('PUT', `/budget/2026-08/categories/${games.id}/target`, { amount: 10_000 });
  for (const month of SPENT_IN) {
    await assign({ month, id: games.id, amount: 15_000 });
    await call('POST', '/transactions', { accountId: account.id, date: `${month}-10`, amount: -15_000, categoryId: games.id });
  }
  await assign({ month: DECEMBER, id: games.id, amount: 10_000 });
  await assign({ month: JANUARY, id: games.id, amount: 10_000 });
  await assign({ month: JANUARY, id: gifts.id, amount: 6000 });
  const readLine = async (month: string, id = games.id) =>
    listLinesOf(await call.body('GET', `/budget/${month}`)).find((line) => line.id === id);
  return { games, gifts, readLine };
}

const raise = (categoryId: string, amount = 15_000) => ({ month: NOVEMBER, changes: [{ categoryId, amount }] });

const listReviewMoves = async () => {
  const { entries } = await testApp.call.body('GET', '/history?show=budget');
  return entries.flatMap((entry) =>
    entry.kind === 'budget' && entry.how === 'review' ? { month: entry.month, changes: entry.changes } : [],
  );
};

describe('reviewing last month', () => {
  it('says what came in and went out, and which targets don’t fit', async () => {
    const { games } = await seedReview();
    expect(await testApp.call.body('GET', '/review')).toMatchObject({
      month: NOVEMBER,
      isReviewed: false,
      income: 0,
      spent: 15_000,
      suggestions: [{ categoryId: games.id, name: 'Games', kind: 'low', suggested: 15_000 }],
    });
  });

  it('says what a change would do without doing it', async () => {
    const { games, readLine } = await seedReview();
    expect(await testApp.call.body('POST', '/review/preview', raise(games.id))).toEqual({
      months: [
        { month: DECEMBER, takenBack: 0, added: 5000 },
        { month: JANUARY, takenBack: 0, added: 5000 },
      ],
      short: 0,
      fromLater: [],
    });
    expect(await readLine(DECEMBER)).toMatchObject({ assigned: 10_000, target: 10_000 });
    expect(await testApp.call.body('GET', '/review')).toMatchObject({ isReviewed: false });
  });

  it('changes targets from this month, funds the months already funded, and records it by month', async () => {
    const { games, readLine } = await seedReview();
    expect(await testApp.call.status('POST', '/review', raise(games.id))).toBe(200);
    expect(await readLine(DECEMBER)).toMatchObject({ assigned: 15_000, target: 15_000 });
    expect(await readLine(JANUARY)).toMatchObject({ assigned: 15_000, target: 15_000 });
    expect(await readLine(NOVEMBER)).toMatchObject({ assigned: 15_000, target: 10_000 });
    const added = [{ name: 'Games', amount: 5000 }];
    const moves = await listReviewMoves();
    expect(moves.toSorted((first, second) => first.month.localeCompare(second.month))).toEqual([
      { month: DECEMBER, changes: added },
      { month: JANUARY, changes: added },
    ]);
    expect(await testApp.call.body('GET', '/review')).toMatchObject({ isReviewed: true, suggestions: [] });
  });

  it('takes from later months only when told to', async () => {
    const { games, gifts, readLine } = await seedReview(ALL_ASSIGNED);
    const preview = await testApp.call.body('POST', '/review/preview', raise(games.id));
    expect(preview).toEqual({ months: [], short: 10_000, fromLater: [{ month: JANUARY, amount: 5000 }] });
    await testApp.call('POST', '/review', { ...raise(games.id), canTakeFromLater: true });
    expect(await readLine(DECEMBER)).toMatchObject({ assigned: 15_000 });
    expect(await readLine(JANUARY, gifts.id)).toMatchObject({ assigned: 1000 });
    expect(await readLine(JANUARY)).toMatchObject({ assigned: 10_000 });
  });

  it('can be skipped, which leaves everything as it was', async () => {
    const { readLine } = await seedReview();
    expect(await testApp.call.body('POST', '/review', { month: NOVEMBER, changes: [] })).toEqual({ ok: true });
    expect(await readLine(DECEMBER)).toMatchObject({ assigned: 10_000, target: 10_000 });
    expect(await listReviewMoves()).toEqual([]);
    expect(await testApp.call.body('GET', '/review')).toMatchObject({ isReviewed: true });
  });
});

describe('a review that’s out of date', () => {
  it('is refused once it has been done, so nothing is added twice', async () => {
    const { games, readLine } = await seedReview();
    await testApp.call('POST', '/review', raise(games.id));
    expect(await testApp.call('POST', '/review', raise(games.id, 20_000))).toMatchObject({
      status: 409,
      body: { code: 'changed_elsewhere' },
    });
    expect(await testApp.call.status('POST', '/review/preview', raise(games.id))).toBe(409);
    expect(await readLine(DECEMBER)).toMatchObject({ assigned: 15_000 });
  });

  it('is refused for another month, or a target that isn’t suggested, and stays to be done', async () => {
    const { games, gifts } = await seedReview();
    expect(await testApp.call.status('POST', '/review', { ...raise(games.id), month: DECEMBER })).toBe(409);
    expect(await testApp.call.status('POST', '/review', raise(gifts.id))).toBe(409);
    expect(await testApp.call.status('POST', '/review/preview', raise(gifts.id))).toBe(409);
    expect(await testApp.call.body('GET', '/review')).toMatchObject({ isReviewed: false });
  });

  it('comes round again the next month', async () => {
    await seedReview();
    await testApp.call('POST', '/review', { month: NOVEMBER, changes: [] });
    testApp.setNow(new Date('2027-01-02T12:00:00Z'));
    expect(await testApp.call.body('GET', '/review')).toMatchObject({ month: DECEMBER, isReviewed: false });
  });
});

const readTag = async () => {
  const response = await testApp.app.request('/api/review', { headers: { authorization: `Bearer ${testApp.call.token}` } });
  return response.headers.get('etag');
};

const isKeptAfter = async (change: () => unknown) => {
  const before = await readTag();
  await change();
  return before === (await readTag());
};

const moveTo = (date: string) => () => {
  testApp.setNow(new Date(`${date}T12:00:00Z`));
};

describe('keeping a copy of the review', () => {
  it('lasts through the month, and through changes that don’t affect it', async () => {
    expect(await isKeptAfter(() => testApp.repository.settings.setSetting('dashboard', {}))).toBe(true);
    expect(await isKeptAfter(() => testApp.repository.payees.setPayeeTags({ payee: 'Cafe', tags: ['treats'] }))).toBe(true);
    expect(await isKeptAfter(moveTo('2026-12-20'))).toBe(true);
  });

  it('ends with the month, a change to the budget, or the review being done', async () => {
    expect(await isKeptAfter(() => testApp.repository.categories.createGroup('Bills'))).toBe(false);
    expect(await isKeptAfter(() => testApp.repository.settings.markReviewed(NOVEMBER))).toBe(false);
    expect(await isKeptAfter(moveTo('2027-01-02'))).toBe(false);
  });
});
