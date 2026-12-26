import { hc } from 'hono/client';
import type { AppType } from '@budget/api';
import { fetchOrKeep } from '#src/offline/fetch-or-keep.ts';

export const client = hc<AppType>(location.origin, { fetch: fetchOrKeep }).api;
