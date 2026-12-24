import { describe, expect, it } from 'vitest';
import { forecastRange, lastForecastDay } from '../src/forecastRange.ts';

const now = new Date('2026-12-24T12:00:00Z');
const range = (query: string) => forecastRange(new URLSearchParams(query), now);

describe('the days a forecast covers', () => {
  it('is the next 12 months, or as many as the address says', () => {
    const year = { from: '2026-12-24', to: '2027-12-31', preset: '12' };
    expect(range('')).toEqual(year);
    expect(range('months=7')).toEqual(year);
    expect(range('months=3')).toEqual({ from: '2026-12-24', to: '2027-03-31', preset: '3' });
  });

  it('is any two days still to come', () => {
    expect(range('start=2027-02-03&end=2027-04-05&months=3')).toEqual({ from: '2027-02-03', to: '2027-04-05', preset: null });
    // It started since, so there's only the rest of it to forecast.
    expect(range('start=2026-12-01&end=2027-04-05')).toEqual({ from: '2026-12-24', to: '2027-04-05', preset: null });
    expect(lastForecastDay(now)).toBe('2031-12-31');
    for (const query of ['start=2027-02-03', 'start=x&end=2027-02-03', 'start=2027-02-03&end=x', 'start=2027-03-01&end=2027-02-01']) {
      expect(range(query).preset).toBe('12');
    }
    expect(range('start=2026-11-01&end=2026-12-01').preset).toBe('12');
    expect(range('start=2027-01-01&end=2032-01-01').preset).toBe('12');
  });
});
