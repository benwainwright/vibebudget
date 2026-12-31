import { formatWhole } from '#src/lib/format.ts';

export const ON_HAND = '#0f63e6';

export const SET_ASIDE = '#d46b08';

export const AGE = '#0f63e6';

export const TREND = 'rgba(0,0,0,0.65)';

export const BELOW_ZERO = '#ff4d4f';

export const HEIGHT = 260;

export const MARGIN = { top: 16, right: 16, bottom: 0, left: 0 };

export const GRID = 'rgba(0,0,0,0.06)';

const AXIS = { tickLine: false, tick: { fontSize: '0.75rem', fill: 'rgba(0,0,0,0.55)' }, tickMargin: 8 };

export const X_AXIS = { ...AXIS, axisLine: { stroke: 'rgba(0,0,0,0.15)' }, interval: 0 };

export const Y_AXIS = { ...AXIS, axisLine: false, width: 'auto' as const, interval: 0 };

export const POUND = 100;

export const CROSSHAIR = { stroke: 'rgba(0,0,0,0.25)', strokeWidth: 1 };

const DOWN = 'y';
const RADIUS = 'r';
const POINT_RADIUS = 4;

export const AT_TOP = { [DOWN]: 0 };

export const ZERO_LINE = { [DOWN]: 0, stroke: 'rgba(0,0,0,0.35)' };

export const POINTED_AT = { [RADIUS]: POINT_RADIUS, stroke: '#fff', strokeWidth: 2 };

export const SMALL_DOT = { [RADIUS]: 2, stroke: 'none', fillOpacity: 0.35 };

export const SOLID_LINE = { strokeWidth: 2, strokeLinejoin: 'round', dot: false, isAnimationActive: false } as const;

export const formatPounds = (amount: number) => formatWhole(Math.round(amount / POUND) * POUND);
