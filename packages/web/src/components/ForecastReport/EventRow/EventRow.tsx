import type { Forecast, ForecastEvent } from '@budget/core';
import { EventTags } from '../EventTags/EventTags.tsx';
import { Muted } from '../../Muted/Muted.tsx';
import { days, money, dayMonth } from '../../../lib/format.ts';
import { Amount } from '../../Amount/Amount.tsx';
import { SetAside } from '../SetAside/SetAside.tsx';

const ledgerDay = (date: string, from: string) =>
  date.slice(0, 4) === from.slice(0, 4) ? dayMonth(date) : `${dayMonth(date)} ${date.slice(2, 4)}`;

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
