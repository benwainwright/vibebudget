import { MS_PER_MINUTE } from '@budget/core';

export { MS_PER_HOUR as QUIET_MS } from '@budget/core';

const HALF_HOUR_MINUTES = 30;
const RETRY_MINUTES = 10;

export const SOON_MS = HALF_HOUR_MINUTES * MS_PER_MINUTE;

export const RETRY_MS = RETRY_MINUTES * MS_PER_MINUTE;
