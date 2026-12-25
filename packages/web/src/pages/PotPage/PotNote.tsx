import { hasText, type Account } from '@budget/core';
import { Muted } from '#src/components/Muted.tsx';

interface PotNoteProperties {
  readonly pot: Account;
  readonly holds: readonly string[];
}

export function PotNote({ pot, holds }: PotNoteProperties) {
  if (hasText(pot.pot?.spentOn)) {
    return <Muted>This pot is outside the budget: money you put in is spent, and money that comes back out returns to its category.</Muted>;
  }
  const kept = holds.length > 0 ? `Holds the money budgeted for ${holds.join(', ')}.` : 'No part of the budget is kept in this pot.';
  return <Muted>{`${kept} Money moved between the pot and its account shows as a transfer, here and in the account.`}</Muted>;
}
