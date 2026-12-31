import { afterEach, describe, expect, it, vi } from 'bun:test';
import { readAllTables } from '#test/support/all-tables.ts';
import { seedBudget, testApp } from '#test/support/app-fixtures.ts';
import { captureLog } from '#test/support/captured-log.ts';
import { whileRefusing } from '#test/support/refuse-writes.ts';
import type { Method } from '#test/support/response-types.ts';

const MONTH = '/budget/2026-12';

type Seeded = Awaited<ReturnType<typeof seedBudget>>;

interface Change {
  name: string;
  method?: Method;
  path: (seeded: Seeded) => string;
  body?: (seeded: Seeded) => unknown;
}

const CHANGES: Change[] = [
  { name: 'assigning', method: 'PUT', path: ({ rent }) => `/categories/${rent.id}`, body: () => ({ amount: 900 }) },
  {
    name: 'moving',
    path: () => '/move',
    body: ({ rent, games }) => ({ fromCategoryId: rent.id, toCategoryId: games.id, amount: 300 }),
  },
  { name: 'resetting what’s assigned', path: () => '/reset' },
  { name: 'resetting what’s available', path: () => '/reset-available', body: () => ({}) },
  { name: 'resetting from now on', path: () => '/reset-onwards' },
  { name: 'resetting overfunding', path: () => '/reset-overfunded', body: () => ({}) },
];

async function seedAssigned() {
  const seeded = await seedBudget();
  const { rent, power } = seeded;
  await testApp.call.body('PUT', `${MONTH}/categories/${rent.id}/target`, { amount: 400 });
  await testApp.call.body('PUT', `${MONTH}/categories/${rent.id}`, { amount: 500 });
  await testApp.call.body('PUT', `/budget/2027-01/categories/${power.id}`, { amount: 700 });
  return seeded;
}

const readAssigned = async () => {
  const assignments = await testApp.repository.assignments.listAssignments();
  return assignments.filter(({ month }) => month === '2026-12').map(({ amount }) => amount);
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a change to the budget that fails part of the way', () => {
  it.each(CHANGES)('leaves everything as it was: $name', async ({ method = 'POST', path, body }) => {
    const seeded = await seedAssigned();
    const { repository, call } = testApp;
    captureLog('error');
    const before = await readAllTables(repository);
    const change = () => call.status(method, `${MONTH}${path(seeded)}`, body?.(seeded));
    expect(await whileRefusing({ repository, write: 'insert on budget_moves', work: change })).toBe(500);
    expect(await readAllTables(repository)).toEqual(before);
    expect(await change()).toBe(200);
    expect(await readAllTables(repository)).not.toEqual(before);
  });
});

describe('two changes to the budget at the same time', () => {
  it('can’t both take the last of a category', async () => {
    const { rent, power, games } = await seedAssigned();
    const move = (toCategoryId: string) =>
      testApp.call.status('POST', `${MONTH}/move`, { fromCategoryId: rent.id, toCategoryId, amount: 500 });
    const statuses = await Promise.all([move(power.id), move(games.id)]);
    expect(statuses.toSorted((first, second) => first - second)).toEqual([200, 400]);
    expect(await readAssigned()).toEqual([500]);
  });

  it('can’t both be typed over the same amount', async () => {
    const { rent } = await seedAssigned();
    const type = (amount: number) => testApp.call.status('PUT', `${MONTH}/categories/${rent.id}`, { amount, was: 500 });
    const statuses = await Promise.all([type(600), type(700)]);
    expect(statuses.toSorted((first, second) => first - second)).toEqual([200, 409]);
  });
});
