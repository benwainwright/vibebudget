import type { Month } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';

const collecting = new WeakMap<QueryClient, ReturnType<typeof startBatch>>();

function startBatch(queryClient: QueryClient) {
  const months: Month[] = [];
  const askOnceCollected = async () => {
    await Promise.resolve();
    collecting.delete(queryClient);
    return unwrap(client.budgets.$get({ query: { months: months.join(',') } }));
  };
  return { months, answer: askOnceCollected() };
}

export async function loadMonthWithOthers(queryClient: QueryClient, month: Month) {
  const batch = collecting.get(queryClient) ?? startBatch(queryClient);
  collecting.set(queryClient, batch);
  batch.months.push(month);
  const budgets = await batch.answer;
  const budget = budgets.find((loaded) => loaded.month === month);
  if (!budget) {
    throw new Error(`The budget for ${month} is missing`);
  }
  return budget;
}
