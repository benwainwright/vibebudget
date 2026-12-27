import type { HistoryEntry } from '#src/queries/useHistory.ts';

const THIS_YEAR = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const ANY_YEAR = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

const dayHeading = (at: Date) => (at.getFullYear() === new Date().getFullYear() ? THIS_YEAR : ANY_YEAR).format(at);

interface DayOfEntries {
  day: string;
  entries: HistoryEntry[];
}

export function byDay(entries: readonly HistoryEntry[]): DayOfEntries[] {
  const days: DayOfEntries[] = [];
  for (const entry of entries) {
    const day = dayHeading(new Date(entry.at));
    const last = days.at(-1);
    if (last?.day === day) {
      last.entries.push(entry);
    } else {
      days.push({ day, entries: [entry] });
    }
  }
  return days;
}
