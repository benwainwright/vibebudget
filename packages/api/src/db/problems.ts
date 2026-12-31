import { getMessage, readProperty } from '@budget/core';

export function describeProblem(error: unknown): Error {
  return new Error(`Couldn’t connect to and set up the database (check DATABASE_URL): ${describeReason(error)}`, { cause: error });
}

const readText = (error: unknown, name: 'code' | 'message'): string => {
  const text = readProperty(error, name);
  return typeof text === 'string' ? text : '';
};

const findCause = (error: unknown): unknown => readProperty(error, 'cause');

export function describeReason(error: unknown): string {
  const cause = findCause(error);
  return readText(cause, 'message') || readText(cause, 'code') || getMessage(error);
}

const PASSING_PROBLEMS = new Set(['ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'ECONNREFUSED', 'EAI_AGAIN', '57P01', '57P03', '08006', '08001']);

const LOST_RACE = new Set(['23505', '42P06', '42P07', '42701', '42710']);

export function isPassingProblem(error: unknown): boolean {
  for (let current = error; current !== undefined; current = findCause(current)) {
    if (
      PASSING_PROBLEMS.has(readText(current, 'code')) ||
      /Connection terminated|timeout exceeded when trying to connect/i.test(readText(current, 'message'))
    ) {
      return true;
    }
  }
  return false;
}

export const hasLostRace = (error: unknown) => LOST_RACE.has(readText(findCause(error), 'code'));
