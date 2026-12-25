import { describe, expect, it } from 'vitest';
import { addedPayment } from '../src/pages/ForecastPage/ScenarioCell/edited-payment.ts';
import type { Base } from '../src/pages/ForecastPage/scenario/scenario.ts';

describe('adding a payment to a scenario', () => {
  const base = { today: '2026-12-17', recurring: [] } as unknown as Base;
  const cell = { base, categoryId: 'food', rule: null };

  it('starts it today in the current month, and on the first in a later one', () => {
    expect(addedPayment('one-off', { ...cell, month: '2026-12' }).payment.date).toBe('2026-12-17');
    expect(addedPayment('one-off', { ...cell, month: '2027-02' }).payment.date).toBe('2027-02-01');
  });

  it('repeats a recurring one monthly', () => {
    expect(addedPayment('recurring', { ...cell, month: '2027-02' })).toMatchObject({
      kind: 'recurring',
      payment: { frequency: 'monthly', categoryId: 'food' },
      replaces: null,
      target: null,
    });
  });
});
