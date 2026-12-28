import type { JoinedStep, Step } from './types.ts';

type Payment = Extract<Step['reason'], { kind: 'payment' }>;

const joinReasons = (joined: Payment, next: Payment): Payment => ({
  ...joined,
  cost: joined.cost + next.cost,
  had: joined.had + next.had,
});

export function joinPayments(steps: readonly Step[]): JoinedStep[] {
  const joined = new Map<string, JoinedStep>();
  for (const [index, step] of steps.entries()) {
    const { reason, month, categoryId, amount } = step;
    const key = reason.kind === 'payment' ? JSON.stringify([month, categoryId, reason.name]) : String(index);
    const first = joined.get(key);
    if (first?.reason.kind === 'payment' && reason.kind === 'payment') {
      const dates = [...(first.dates ?? [first.reason.date]), reason.date];
      joined.set(key, { ...first, amount: first.amount + amount, dates, reason: joinReasons(first.reason, reason) });
    } else {
      joined.set(key, step);
    }
  }
  return Array.from(joined, ([, step]) => step);
}
