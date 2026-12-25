import { yearOf, type Forecast, type ForecastEvent } from '@budget/core';
import { EventTags } from './EventTags.tsx';
import { Muted } from '#src/components/Muted.tsx';
import { days, money, dayMonth } from '#src/lib/format.ts';
import { Amount } from '#src/components/Amount.tsx';
import { SetAside } from './SetAside.tsx';

const YEAR_ENDING = -2;

const ledgerDay = (date: string, from: string) =>
  yearOf(date) === yearOf(from) ? dayMonth(date) : `${dayMonth(date)} ${yearOf(date).slice(YEAR_ENDING)}`;

interface EventRowProperties {
  readonly data: Forecast;
  readonly isNarrow: boolean;
  readonly event: ForecastEvent;
}

export function EventRow({ data, isNarrow, event }: EventRowProperties) {
  return (
    <tr
      data-testid={`event-${event.name}-${event.date}`}
      style={
        data.shortPayments.some((short) => short.date === event.date && short.name === event.name) ? { background: '#fff1f0' } : undefined
      }
    >
      <td style={{ whiteSpace: 'nowrap' }}>{ledgerDay(event.date, data.from)}</td>
      <td>
        {event.name} <EventTags event={event} />
        {isNarrow && event.age !== null && (
          <div>
            <Muted small>{days(event.age)} old</Muted>
          </div>
        )}
      </td>
      <td className="num">
        <Amount value={event.amount} />
      </td>
      {!isNarrow && <td className="num">{event.age !== null && <Muted>{days(event.age)}</Muted>}</td>}
      <td className="num">
        <Amount value={event.balance} />
        {isNarrow && event.setAside > 0 && <SetAside amount={event.setAside} />}
      </td>
      {!isNarrow && <td className="num">{event.setAside > 0 ? money(event.setAside) : '–'}</td>}
    </tr>
  );
}
