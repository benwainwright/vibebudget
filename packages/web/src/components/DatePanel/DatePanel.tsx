import { MonthHeading } from './MonthHeading/MonthHeading.tsx';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';
import { Calendar } from 'antd';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

interface DatePanelProperties {
  readonly typed: string;
  readonly onPick: (date: string) => void;
}

export function DatePanel({ typed, onPick }: DatePanelProperties) {
  const date = (text: string) => (ISO_DATE.test(text) && dayjs(text).isValid() ? dayjs(text) : null);
  const [shown, setShown] = useState<Dayjs>(date(typed) ?? dayjs());
  const [lastTyped, setLastTyped] = useState(typed);
  if (typed !== lastTyped) {
    setLastTyped(typed);
    const next = date(typed);
    if (next) setShown(next);
  }
  return (
    <div
      role="group"
      aria-label="Pick a date"
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      style={{ width: 280 }}
    >
      <Calendar
        fullscreen={false}
        value={shown}
        onPanelChange={setShown}
        onSelect={(date, { source }) => {
          setShown(date);
          if (source === 'date') onPick(date.format('YYYY-MM-DD'));
        }}
        headerRender={({ value, onChange }) => <MonthHeading onChange={onChange} value={value} />}
      />
    </div>
  );
}
