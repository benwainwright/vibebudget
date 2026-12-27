import styles from './DayEntries.module.css';
import type { HistoryEntry } from '#src/queries/useHistory.ts';
import { Typography, Card } from 'antd';
import { Entry } from '#src/pages/HistoryPage/Entry/Entry.tsx';
import type { useHistoryPage } from '#src/pages/HistoryPage/useHistoryPage.ts';

interface DayEntriesProperties extends Pick<
  ReturnType<typeof useHistoryPage>,
  'isOpen' | 'toggle'
> {
  readonly day: string;
  readonly happened: readonly HistoryEntry[];
}

export function DayEntries({ isOpen, toggle, day, happened }: Readonly<DayEntriesProperties>) {
  return (
    <div>
      <Typography.Title level={2} style={{ fontSize: '0.9375rem', marginBottom: 8 }}>
        {day}
      </Typography.Title>
      <Card styles={{ body: { padding: 0 } }}>
        <ul className={styles['historyList']} aria-label={day}>
          {happened.map((entry) => (
            <Entry
              key={entry.id}
              entry={entry}
              open={isOpen(entry.id)}
              onToggle={() => {
                toggle(entry.id);
              }}
            />
          ))}
        </ul>
      </Card>
    </div>
  );
}
