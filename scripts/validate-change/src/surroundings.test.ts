import { expect, test } from 'bun:test';
import { describeSurroundings } from './surroundings.ts';

test('changes with the day and with the installed packages, not with the time', () => {
  const morning = describeSurroundings(new Date(2026, 11, 25, 9), 'packages');
  expect(describeSurroundings(new Date(2026, 11, 25, 17), 'packages')).toBe(morning);
  expect(describeSurroundings(new Date(2026, 11, 26, 9), 'packages')).not.toBe(morning);
  expect(describeSurroundings(new Date(2026, 11, 25, 9), 'newer packages')).not.toBe(morning);
});
