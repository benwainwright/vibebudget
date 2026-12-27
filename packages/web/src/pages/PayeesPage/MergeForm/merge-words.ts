import type { PayeeSummary } from '@budget/core';

const MERGING = {
  title: 'Merge payees',
  action: 'Merge',
  rule: 'Add a rule so future transactions with these payees get this name',
};

const RENAMING = {
  title: 'Rename payee',
  action: 'Rename',
  rule: 'Add a rule so future transactions with this payee get this name',
};

export const isOnlyRenaming = (payees: readonly PayeeSummary[]) => payees.length === 1;

export const mergeWords = (payees: readonly PayeeSummary[]) => (isOnlyRenaming(payees) ? RENAMING : MERGING);
