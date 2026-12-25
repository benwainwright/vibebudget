import { whole } from '../../lib/format.ts';

export const ON_HAND = '#1677ff';

export const SET_ASIDE = '#d46b08';

export const AGE = '#1677ff';

export const TREND = 'rgba(0,0,0,0.65)';

export const BELOW_ZERO = '#ff4d4f';

export const HEIGHT = 260;

export const MARGIN = { top: 16, right: 16, bottom: 0, left: 0 };

export const GRID = 'rgba(0,0,0,0.06)';

const AXIS = { tickLine: false, tick: { fontSize: 12, fill: 'rgba(0,0,0,0.55)' }, tickMargin: 8 };

export const X_AXIS = { ...AXIS, axisLine: { stroke: 'rgba(0,0,0,0.15)' }, interval: 0 };

export const Y_AXIS = { ...AXIS, axisLine: false, width: 'auto' as const, interval: 0 };

export const POUND = 100;

export const CROSSHAIR = { stroke: 'rgba(0,0,0,0.25)', strokeWidth: 1 };

export const pounds = (amount: number) => whole(Math.round(amount / 100) * 100);
