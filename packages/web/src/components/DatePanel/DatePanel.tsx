import { Calendar } from 'antd';
import { MonthHeading } from './MonthHeading.tsx';
import { useDatePanel, type DatePanelProperties } from './useDatePanel.ts';

export function DatePanel({ typed, onPick }: DatePanelProperties) {
  const { shown, setShown, select } = useDatePanel({ typed, onPick });
  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      style={{ width: 280 }}
    >
      <div role="group" aria-label="Pick a date">
        <Calendar
          fullscreen={false}
          value={shown}
          onPanelChange={setShown}
          onSelect={select}
          headerRender={({ value, onChange }) => <MonthHeading onChange={onChange} value={value} />}
        />
      </div>
    </div>
  );
}
