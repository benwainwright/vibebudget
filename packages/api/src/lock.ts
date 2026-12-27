import type { Repository } from './repository/repository.ts';

export interface LockTimes {
  holdMs: number;
  waitMs: number;
  pollMs: number;
}

interface LockedWork<T> {
  repository: Repository;
  key: string;
  times: LockTimes;
  now: () => Date;
  work: () => Promise<T>;
  busy: () => T | Promise<T>;
}

export async function withLock<T>({
  repository,
  key,
  times,
  now,
  work,
  busy,
}: LockedWork<T>): Promise<T> {
  const token = crypto.randomUUID();
  const deadline = Date.now() + times.waitMs;
  const canClaimLock = () =>
    repository.settings.claimLock({
      key,
      token,
      now: now().toISOString(),
      until: new Date(now().getTime() + times.holdMs).toISOString(),
    });
  while (!(await canClaimLock())) {
    if (Date.now() >= deadline) {
      return busy();
    }
    await new Promise((resolve) => setTimeout(resolve, times.pollMs));
  }
  try {
    return await work();
  } finally {
    await repository.settings.releaseLock(key, token);
  }
}
