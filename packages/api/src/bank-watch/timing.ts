import { MS_PER_HOUR, MS_PER_MINUTE } from '@budget/core';

/**
 * How long a quick sync can go without being needed before it runs anyway,
 * for what doesn't change a balance, such as a payment settling.
 */
export const QUIET_MS = MS_PER_HOUR;

const HALF_HOUR_MINUTES = 30;
const RETRY_MINUTES = 10;

/** How close to being due someone is synced along with anyone else. */
export const SOON_MS = HALF_HOUR_MINUTES * MS_PER_MINUTE;

/** How long after a sync fails before trying again. */
export const RETRY_MS = RETRY_MINUTES * MS_PER_MINUTE;
