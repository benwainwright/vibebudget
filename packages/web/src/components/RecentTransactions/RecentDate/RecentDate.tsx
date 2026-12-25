import { formatDate } from '../../../lib/format.ts';

export function RecentDate({ date }: { date: string }) {
  const full = formatDate(date);
  const year = full.lastIndexOf(' ');
  return (
    <span className="recent-date" title={full}>
      {full.slice(0, year)}
      <span className="recent-year">{full.slice(year)}</span>
    </span>
  );
}
