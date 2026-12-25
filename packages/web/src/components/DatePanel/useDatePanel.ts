import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const readDate = (text: string) => (ISO_DATE.test(text) && dayjs(text).isValid() ? dayjs(text) : null);

export interface DatePanelProperties {
  readonly typed: string;
  readonly onPick: (date: string) => void;
}

export function useDatePanel({ typed, onPick }: DatePanelProperties) {
  const typedDate = readDate(typed);
  const [shown, setShown] = useState<Dayjs>(typedDate ?? dayjs());
  const [lastTyped, setLastTyped] = useState(typed);
  if (typed !== lastTyped) {
    setLastTyped(typed);
    if (typedDate) {
      setShown(typedDate);
    }
  }
  const select = (date: Dayjs, { source }: { source: string }) => {
    setShown(date);
    if (source === 'date') {
      onPick(date.format('YYYY-MM-DD'));
    }
  };
  return { shown, setShown, select };
}
