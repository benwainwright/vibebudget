import type { SettingsStore } from './repository/settings.ts';

export interface LockTimes {
  holdMs: number;
  waitMs: number;
  pollMs: number;
}

export interface LockKeeper {
  settings: Pick<SettingsStore, 'claimLock' | 'releaseLock'>;
}

interface LockedWork<Value> {
  repository: LockKeeper;
  key: string;
  times: LockTimes;
  now: () => Date;
  work: () => Promise<Value>;
  busy: () => Value | Promise<Value>;
}

export async function withLock<Value>({ repository, key, times, now, work, busy }: LockedWork<Value>): Promise<Value> {
  const token = crypto.randomUUID();
  const deadline = Date.now() + times.waitMs;
  const canClaimLock = () =>
    repository.settings.claimLock({ key, token, now: now().toISOString(), until: new Date(now().getTime() + times.holdMs).toISOString() });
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
