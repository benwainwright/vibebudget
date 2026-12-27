import { describe, expect, it } from 'vitest';
import { testApp } from '#test/support/review-fixes-fixtures.ts';

describe('a schedule’s next payment', () => {
  it('must come after the first, whichever of them changes', async () => {
    const { id } = await testApp.call.body('POST', '/recurring', {
      name: 'Rent',
      frequency: 'monthly',
      query: 'payee ~ "rent"',
      anchorDate: '2026-12-01',
      nextDate: '2027-01-04',
    });
    const change = async (fields: Record<string, unknown>) =>
      await testApp.call.status('PATCH', `/recurring/${id}`, fields);
    expect(await change({ nextDate: '2026-12-01' })).toBe(400);
    expect(await change({ anchorDate: '2027-01-04' })).toBe(400);
    expect(await change({ anchorDate: '2027-01-03' })).toBe(200);
    expect(await change({ anchorDate: '2027-02-01', nextDate: '2027-03-03' })).toBe(200);
    expect(await change({ anchorDate: '2027-04-01', nextDate: null })).toBe(200);
    expect(await change({ nextDate: '2027-04-02' })).toBe(200);
    expect(await change({ name: 'Flat' })).toBe(200);
    expect(
      await testApp.call.status('PATCH', '/recurring/missing', { nextDate: '2026-12-01' }),
    ).toBe(404);
  });
});
