import { expect, test } from 'vitest';
import { readOutput, runQuietly } from './run-command.ts';

const node = (script: string) => ({
  name: 'Script',
  command: process.execPath,
  options: ['-e', script],
});
const missing = { name: 'Missing', command: 'no-such-command', options: [] };

test('keeps what a quiet command prints, errors included', async () => {
  const outcome = await runQuietly(
    node("process.stdout.write('one'); process.stderr.write('two'); process.exitCode = 1;"),
  );
  expect(outcome).toMatchObject({ name: 'Script', isPassed: false });
  expect(outcome.output).toContain('one');
  expect(outcome.output).toContain('two');
});

test('says when a command passed', async () => {
  await expect(runQuietly(node(''))).resolves.toEqual({
    name: 'Script',
    isPassed: true,
    output: '',
  });
});

test('fails a command that can’t start', async () => {
  await expect(runQuietly(missing)).resolves.toMatchObject({
    isPassed: false,
    output: expect.stringContaining('ENOENT') as string,
  });
  await expect(readOutput(missing)).rejects.toThrow('ENOENT');
});

test('reads a command’s output, or throws if it fails', async () => {
  await expect(readOutput(node("process.stdout.write('£1')"))).resolves.toBe('£1');
  await expect(readOutput(node('process.exitCode = 1'))).rejects.toThrow('Script failed');
});

test('stops a command when told to', async () => {
  const controller = new AbortController();
  const stopped = runQuietly(node('setInterval(() => {}, 1000)'), controller.signal);
  controller.abort();
  await expect(stopped).resolves.toMatchObject({ isPassed: false });
});
