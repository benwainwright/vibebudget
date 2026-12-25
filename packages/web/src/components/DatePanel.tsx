import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button, Calendar, Flex, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A month of days to pick a date from, for the query box's suggestions. It
 * opens on the date typed so far, if it's one, and keeps the query box's
 * focus, so typing carries on.
 */
export function DatePanel({ typed, onPick }: { typed: string; onPick: (date: string) => void }) {
  const date = (text: string) => (ISO_DATE.test(text) && dayjs(text).isValid() ? dayjs(text) : null);
  const [shown, setShown] = useState<Dayjs>(date(typed) ?? dayjs());
  // Typing a whole date shows its month.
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
      // Clicking in it mustn't take the focus from the query box.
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
        headerRender={({ value, onChange }) => (
          <Flex justify="space-between" align="center" style={{ padding: '4px 8px' }}>
            <Button
              type="text"
              size="small"
              icon={<LeftOutlined aria-hidden />}
              aria-label="Previous month"
              onClick={() => {
                onChange(value.subtract(1, 'month'));
              }}
            />
            <Typography.Text strong>{value.format('MMMM YYYY')}</Typography.Text>
            <Button
              type="text"
              size="small"
              icon={<RightOutlined aria-hidden />}
              aria-label="Next month"
              onClick={() => {
                onChange(value.add(1, 'month'));
              }}
            />
          </Flex>
        )}
      />
    </div>
  );
}
