import { attempt } from './attempt.ts';
import { log } from './log.ts';

export function startOnce<Started>(start: () => Promise<Started>): () => Promise<Started> {
  let ready: Promise<Started> | undefined;
  return () =>
    (ready ??= attempt(start, (error) => {
      ready = undefined;
      log.error(error, 'The API couldn’t start');
      throw error;
    }));
}
