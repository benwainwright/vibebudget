import { sum, getValue, hasText } from '@budget/core';
import { formatDate } from '#src/lib/format.ts';
import { describeFrequencyLabel } from '#src/lib/labels.ts';
import type { CellPayment } from '#src/pages/ForecastPage/scenario/scenario.ts';

const NOTES = { real: '', stopping: ' · stops or changes later', stopped: ' · removed' };

const findReplacedBy = (item: CellPayment): string | null => {
  if (item.kind === 'own') {
    return item.payment.recurringId;
  }
  return item.kind === 'real' ? null : item.schedule.id;
};

const getNoteFor = ({ kind }: CellPayment, replaced: string | null) => {
  if (kind !== 'own') {
    return getValue(NOTES, kind);
  }
  return hasText(replaced) ? ' · changed' : ' · only in this scenario';
};

export function describePayment(item: CellPayment, today: string) {
  const { payments } = item;
  const { name, frequency } = item.kind === 'own' ? item.payment : item.schedule;
  const replaced = findReplacedBy(item);
  const dates = payments.map((payment) => formatDate(payment.date)).join(', ');
  const amounts = payments.map((payment) => payment.amount).filter((amount) => amount !== null);
  return {
    name,
    frequency,
    replaced,
    amount: amounts.length < payments.length ? null : sum(amounts),
    isPast: frequency === 'once' && payments.every((payment) => payment.date < today),
    detail: `${describeFrequencyLabel(frequency)} · ${dates}${getNoteFor(item, replaced)}`,
  };
}
