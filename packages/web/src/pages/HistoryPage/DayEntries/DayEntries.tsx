import type { HistoryEntry } from '../../../queries/useHistory.ts';
import { Typography, Card } from 'antd';
import { Entry } from '../Entry/Entry.tsx';
import type { useHistoryPage } from '../useHistoryPage.ts';

interface DayEntriesProperties extends Pick<ReturnType<typeof useHistoryPage>, 'isOpen' | 'setToggled' | 'toggled'> {
  readonly day: string;
  readonly happened: readonly HistoryEntry[];
}

export function DayEntries({ isOpen, setToggled, toggled, day, happened }: Readonly<DayEntriesProperties>) {
  return (
    <div>
      <Typography.Title level={3} style={{ fontSize: 15, marginBottom: 8 }}>
        {day}
      </Typography.Title>
      <Card styles={{ body: { padding: 0 } }}>
        <ul className="history-list" aria-label={day}>
          {happened.map((entry) => (
            <Entry
              key={entry.id}
              entry={entry}
              open={isOpen(entry.id)}
              onToggle={() => {
                setToggled(new Map(toggled).set(entry.id, !isOpen(entry.id)));
              }}
            />
          ))}
        </ul>
      </Card>
    </div>
  );
}
