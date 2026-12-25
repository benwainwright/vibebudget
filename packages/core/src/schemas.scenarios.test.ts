import { describe, expect, it } from 'vitest';
import { EMPTY_OVERLAY, scenarioOverlaySchema } from './index.ts';

describe('the scenario schema', () => {
  it('fills in what is left out, and refuses a payment of nothing or one that ends before it starts', () => {
    const parse = (fields: Record<string, unknown>) =>
      scenarioOverlaySchema.safeParse({
        ...EMPTY_OVERLAY,
        payments: [{ id: 'a', name: 'A', amount: -1, frequency: 'monthly', date: '2027-02-01', ...fields }],
      });
    expect(parse({}).data?.payments[0]).toMatchObject({
      until: null,
      categoryId: null,
      isSalary: false,
      fromTarget: false,
      recurringId: null,
    });
    expect(parse({ until: '2027-02-01' }).success).toBe(true);
    expect(parse({ amount: 0 }).success).toBe(false);
    expect(parse({ until: '2027-01-31' }).success).toBe(false);
  });
});
