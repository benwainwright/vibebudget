import { hasText } from '@budget/core';

export function databaseProblem(error: unknown): Error {
  return new Error(`Couldn’t connect to and set up the database (check DATABASE_URL): ${reasonOf(error)}`, { cause: error });
}

export function reasonOf(error: unknown): string {
  const cause = (error as { cause?: { message?: string; code?: string } }).cause;
  return [cause?.message, cause?.code].find((reason) => hasText(reason)) ?? (error as Error).message;
}

const PASSING_PROBLEMS = new Set(['ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'ECONNREFUSED', 'EAI_AGAIN', '57P01', '57P03', '08006', '08001']);

const LOST_RACE = new Set(['23505', '42P06', '42P07', '42701', '42710']);

export function isPassingProblem(error: unknown): boolean {
  for (
    let current = error as { code?: string; message?: string; cause?: unknown } | undefined;
    current;
    current = current.cause as typeof current
  ) {
    if (hasText(current.code) && PASSING_PROBLEMS.has(current.code)) {
      return true;
    }
    if (/Connection terminated|timeout exceeded when trying to connect/i.test(current.message ?? '')) {
      return true;
    }
  }
  return false;
}

export const hasLostRace = (error: unknown) => LOST_RACE.has((error as { cause?: { code?: string } }).cause?.code ?? '');
