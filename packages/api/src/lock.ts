import type { Repository } from './repository/index.ts';

export interface LockTimes {
  /** A lock left by a run that died runs out after this long. */
  holdMs: number;
  /** How long to wait for someone else's. */
  waitMs: number;
  pollMs: number;
}

/**
 * Does `work` while nothing else holds the lock `key`, waiting for whoever
 * has it to finish first. When they take too long, it does `busy` instead.
 */
export async function withLock<T>(
  repository: Repository,
  key: string,
  times: LockTimes,
  now: () => Date,
  work: () => Promise<T>,
  busy: () => T | Promise<T>,
): Promise<T> {
  const token = crypto.randomUUID();
  const deadline = Date.now() + times.waitMs;
  const claim = () =>
    repository.settings.claimLock(key, token, now().toISOString(), new Date(now().getTime() + times.holdMs).toISOString());
  while (!(await claim())) {
    if (Date.now() >= deadline) return busy();
    await new Promise((resolve) => setTimeout(resolve, times.pollMs));
  }
  try {
    return await work();
  } finally {
    await repository.settings.releaseLock(key, token);
  }
}
