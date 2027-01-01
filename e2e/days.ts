import { TODAY } from './support.ts';

const DAY_MS = 86_400_000;

export const daysFromToday = (count: number): string => new Date(Date.parse(TODAY) + count * DAY_MS).toISOString().slice(0, 10);

export function findYesterdayInThisMonth(): string {
  const firstOfMonth = `${TODAY.slice(0, 7)}-01`;
  const yesterday = daysFromToday(-1);
  return yesterday < firstOfMonth ? firstOfMonth : yesterday;
}

export function asPicked(isoDate: string): string {
  const [year = '', , day] = isoDate.split('-', 3);
  const month = new Date(isoDate).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  return `${String(Number(day))} ${month} ${year}`;
}
