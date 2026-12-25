import type { HistoryShow, HistoryCursor } from '@budget/core';
import { unwrap } from '../api/unwrap.ts';
import { client } from '../api/client.ts';

export const historyRequest = (query: { show: HistoryShow } & Partial<HistoryCursor>) => unwrap(client.history.$get({ query }));
