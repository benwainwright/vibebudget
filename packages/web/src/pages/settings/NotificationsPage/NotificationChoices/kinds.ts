import type { NotificationKind } from '@budget/core';

interface DescribedKind {
  kind: NotificationKind;
  label: string;
  about: string;
}

export const KINDS: readonly DescribedKind[] = [
  { kind: 'overspent', label: 'Overspent categories', about: 'A category drops below zero.' },
  { kind: 'bills', label: 'Bills at risk', about: 'A category can’t cover its bills before your next pay day.' },
  { kind: 'forecast', label: 'Money runs out', about: 'The forecast drops below zero, or into money you set aside.' },
  { kind: 'uncategorised', label: 'Uncategorised transactions', about: 'No rule could categorise a payment.' },
  { kind: 'prices', label: 'Price rises', about: 'A scheduled payment starts costing more than it did.' },
  { kind: 'autoBudget', label: 'Auto budget', about: 'It ran by itself. The badge counts runs you haven’t seen.' },
];
