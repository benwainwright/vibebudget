import type { PayeeSummary } from '@budget/core';
import { ENTER_NAME } from '#src/lib/problem-texts.ts';
import { isOnlyRenaming } from './merge-words.ts';

export function nameProblem(name: string, payees: readonly PayeeSummary[]): string | undefined {
  const typed = name.trim();
  if (typed === '') {
    return ENTER_NAME;
  }
  const isUnchanged = payees.some((payee) => payee.name === name || payee.name === typed);
  return isUnchanged && isOnlyRenaming(payees) ? 'Enter a different name' : undefined;
}
