import { expect, it, vi } from 'bun:test';
import { log } from '#src/log.ts';
import { startOnce } from '#src/start-once.ts';

it('starts once however often it’s asked, and tries again after a failure', async () => {
  const error = vi.spyOn(log, 'error').mockImplementation(() => undefined);
  const work = vi.fn(() => Promise.resolve('started')).mockRejectedValueOnce(new Error('asleep'));
  const start = startOnce(work);
  await expect(Promise.all([start(), start()])).rejects.toThrow('asleep');
  expect(await Promise.all([start(), start()])).toEqual(['started', 'started']);
  expect(work).toHaveBeenCalledTimes(2);
  expect(error).toHaveBeenCalledWith(new Error('asleep'), 'The API couldn’t start');
});
