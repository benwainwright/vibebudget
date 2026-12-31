import { randomUUID } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, test } from 'bun:test';
import { NO_TIMES, readTimes, writeTimes } from './test-times.ts';

const FOLDER = mkdtempSync(path.join(tmpdir(), 'test-times-'));
const newFile = () => path.join(FOLDER, `${randomUUID()}.json`);

describe('the saved test times', () => {
  test('are read back as they were written', () => {
    const file = newFile();
    const times = new Map([['a.test.ts', 12.5]]);
    writeTimes(file, times);
    expect(readTimes(file)).toEqual(times);
  });

  test('are empty when none are saved', () => {
    expect(readTimes(newFile())).toEqual(NO_TIMES);
  });

  test.each(['null', '{"a.test.ts":"slow"}'])('leave out what isn’t a time, as in %s', (saved) => {
    const file = newFile();
    writeFileSync(file, saved);
    expect(readTimes(file)).toEqual(NO_TIMES);
  });
});
