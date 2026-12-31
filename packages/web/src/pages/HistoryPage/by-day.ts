import { formatDayHeading } from '#src/lib/format.ts';
import type { HistoryEntry } from '#src/queries/useHistory.ts';

interface DayOfEntries {
  day: string;
  entries: HistoryEntry[];
}

export function groupByDay(entries: readonly HistoryEntry[]): DayOfEntries[] {
  const days: DayOfEntries[] = [];
  for (const entry of entries) {
    const day = formatDayHeading(new Date(entry.at));
    const last = days.at(-1);
    if (last?.day === day) {
      last.entries.push(entry);
    } else {
      days.push({ day, entries: [entry] });
    }
  }
  return days;
}
