import { TODAY } from './support.ts';

const DAY_MS = 86_400_000;

export const daysFromToday = (count: number): string => new Date(Date.parse(TODAY) + count * DAY_MS).toISOString().slice(0, 10);
