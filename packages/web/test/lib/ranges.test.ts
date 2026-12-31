import { describe, expect, it } from 'bun:test';
import { buildForecastRange, getLastForecastDay } from '#src/lib/forecast-range.ts';
import { findChosenRange, stepRange, stepWithin } from '#src/lib/report-range.ts';
import { getLastUpcomingDay, buildUpcomingRange } from '#src/lib/upcoming-range.ts';

const TODAY = '2026-12-17';
const now = new Date(`${TODAY}T12:00:00Z`);

const upcoming = (query: string) => buildUpcomingRange(new URLSearchParams(query), now);

const forecasting = (query: string) => buildForecastRange(new URLSearchParams(query), now);

describe('the dates of the coming up page', () => {
  it('uses your own dates, starting no earlier than today', () => {
    expect(upcoming('from=2026-12-20&to=2027-01-05')).toEqual({ from: '2026-12-20', to: '2027-01-05', preset: null });
    expect(upcoming('from=2026-01-01&to=2027-01-05')).toEqual({ from: TODAY, to: '2027-01-05', preset: null });
  });

  it('uses the preset, or a month without one', () => {
    expect(upcoming('range=week')).toEqual({ from: TODAY, to: '2026-12-24', preset: 'week' });
    expect(upcoming('range=year')).toEqual({ from: TODAY, to: '2027-12-17', preset: 'year' });
    expect(upcoming('')).toEqual({ from: TODAY, to: '2027-01-17', preset: 'month' });
    expect(upcoming('from=2026-12-20')).toHaveProperty('preset', 'month');
    expect(upcoming('from=2026-12-20&to=2040-01-01')).toHaveProperty('preset', 'month');
  });

  it('goes up to the last day it can be asked for', () => {
    expect(getLastUpcomingDay(TODAY)).toBe('2031-11-30');
    expect(upcoming(`from=${TODAY}&to=${getLastUpcomingDay(TODAY)}`)).toHaveProperty('preset', null);
  });
});

describe('the dates of the forecast', () => {
  it('takes your own dates from today to the last day it can work out', () => {
    expect(forecasting(`start=2027-01-10&end=${TODAY}`)).toHaveProperty('preset', '12');
    expect(forecasting(`start=2026-12-01&end=${TODAY}`)).toEqual({ from: TODAY, to: TODAY, preset: null });
    expect(forecasting('start=2026-12-01&end=2026-12-16')).toHaveProperty('preset', '12');
    expect(forecasting(`start=2027-01-10&end=${getLastForecastDay(now)}`)).toEqual({
      from: '2027-01-10',
      to: getLastForecastDay(now),
      preset: null,
    });
  });
});

describe('the dates of a report', () => {
  it('steps by whole months only when it covers whole months', () => {
    expect(stepRange({ from: '2026-02-01', to: '2026-03-31' }, 1)).toEqual({ from: '2026-04-01', to: '2026-05-31' });
    expect(stepRange({ from: '2026-02-01', to: '2026-03-31' }, -1)).toEqual({ from: '2025-12-01', to: '2026-01-31' });
    expect(stepRange({ from: '2026-02-01', to: '2026-02-10' }, 1)).toEqual({ from: '2026-02-11', to: '2026-02-20' });
    expect(stepRange({ from: '2026-02-11', to: '2026-02-20' }, -1)).toEqual({ from: '2026-02-01', to: '2026-02-10' });
  });

  it('stops at the first and last days there are', () => {
    const range = { from: '2026-12-17', to: '2026-12-26' };
    const step = (direction: -1 | 1, limits: { first?: string; last?: string } = {}) =>
      stepWithin(range, { direction, first: limits.first, last: limits.last });
    expect(step(-1)).toEqual({ from: '2026-12-07', to: '2026-12-16' });
    expect(step(-1, { first: '2026-12-17' })).toBeNull();
    expect(step(-1, { first: '2026-12-12' })).toEqual({ from: '2026-12-12', to: '2026-12-16' });
    expect(step(1, { last: '2027-01-02' })).toEqual({ from: '2026-12-27', to: '2027-01-02' });
    expect(step(1, { last: '2026-12-26' })).toBeNull();
  });

  it('needs two real dates in order', () => {
    expect(findChosenRange('2026-02-01', '2026-02-01')).toEqual({ from: '2026-02-01', to: '2026-02-01' });
    expect(findChosenRange('2026-02-02', '2026-02-01')).toBeNull();
    expect(findChosenRange('2026-02-01', null)).toBeNull();
    expect(findChosenRange(null, '2026-02-01')).toBeNull();
    expect(findChosenRange('2026-02-01', 'soon')).toBeNull();
    expect(findChosenRange('2026-02-31', '2026-03-01')).toBeNull();
  });
});
