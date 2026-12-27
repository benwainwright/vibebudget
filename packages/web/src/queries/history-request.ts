import type { HistoryShow, HistoryCursor } from '@budget/core';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';

export const historyRequest = (query: { show: HistoryShow } & Partial<HistoryCursor>) =>
  unwrap(client.history.$get({ query }));
