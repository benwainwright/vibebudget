import { describe, expect, it } from 'bun:test';
import { computeBadgeCount, DEFAULT_NOTIFICATION_SETTINGS, isBadgeUsed, NOTIFICATION_KINDS } from '#src/notifications.ts';
import { recordOf } from '#src/lookup.ts';

const counts = { overspent: 2, bills: 1, forecast: 1, uncategorised: 5, prices: 0, autoBudget: 3 };

describe('the app icon’s badge', () => {
  it('adds up every kind to start with', () => {
    expect(computeBadgeCount(DEFAULT_NOTIFICATION_SETTINGS, counts)).toBe(12);
    expect(isBadgeUsed(DEFAULT_NOTIFICATION_SETTINGS)).toBe(true);
  });

  it('leaves out kinds whose badge is off, whether or not they notify', () => {
    const settings = {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      uncategorised: { notify: true, badge: false },
      overspent: { notify: false, badge: true },
    };
    expect(computeBadgeCount(settings, counts)).toBe(7);
  });

  it('isn’t used once every kind’s badge is off', () => {
    const settings = recordOf(NOTIFICATION_KINDS, () => ({ notify: true, badge: false }));
    expect(isBadgeUsed(settings)).toBe(false);
    expect(computeBadgeCount(settings, counts)).toBe(0);
  });
});
