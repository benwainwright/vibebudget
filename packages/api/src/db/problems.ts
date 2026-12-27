import { messageOf, propertyOf } from '@budget/core';

export function databaseProblem(error: unknown): Error {
  return new Error(
    `Couldn’t connect to and set up the database (check DATABASE_URL): ${reasonOf(error)}`,
    { cause: error },
  );
}

const textOf = (error: unknown, name: 'code' | 'message'): string => {
  const text = propertyOf(error, name);
  return typeof text === 'string' ? text : '';
};

const causeOf = (error: unknown): unknown => propertyOf(error, 'cause');

export function reasonOf(error: unknown): string {
  const cause = causeOf(error);
  return textOf(cause, 'message') || textOf(cause, 'code') || messageOf(error);
}

const PASSING_PROBLEMS = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  'ECONNREFUSED',
  'EAI_AGAIN',
  '57P01',
  '57P03',
  '08006',
  '08001',
]);

const LOST_RACE = new Set(['23505', '42P06', '42P07', '42701', '42710']);

export function isPassingProblem(error: unknown): boolean {
  for (let current = error; current !== undefined; current = causeOf(current)) {
    if (
      PASSING_PROBLEMS.has(textOf(current, 'code')) ||
      /Connection terminated|timeout exceeded when trying to connect/i.test(
        textOf(current, 'message'),
      )
    ) {
      return true;
    }
  }
  return false;
}

export const hasLostRace = (error: unknown) => LOST_RACE.has(textOf(causeOf(error), 'code'));
