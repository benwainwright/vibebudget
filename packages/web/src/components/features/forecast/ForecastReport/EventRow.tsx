import { DashCell } from './DashCell.tsx';
import type { Forecast, ForecastEvent } from '@budget/core';
import { EventTags } from './EventTags.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { days, formatDate } from '#src/lib/format.ts';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { SetAside } from './SetAside.tsx';

interface EventRowProperties {
  readonly data: Forecast;
  readonly isNarrow: boolean;
  readonly event: ForecastEvent;
}

export function EventRow({ data, isNarrow, event }: EventRowProperties) {
  const isShort = data.shortPayments.some(
    (short) => short.date === event.date && short.name === event.name,
  );
  return (
    <tr
      data-testid={`event-${event.name}-${event.date}`}
      style={isShort ? { background: '#fff1f0' } : undefined}
    >
      <td style={{ whiteSpace: 'nowrap' }}>{formatDate(event.date)}</td>
      <th scope="row">
        {event.name} <EventTags event={event} isShort={isShort} />
        {isNarrow && event.age !== null && (
          <div>
            <Muted small>{days(event.age)} old</Muted>
          </div>
        )}
      </th>
      <td className="num">
        <Amount value={event.amount} />
      </td>
      {!isNarrow && (
        <td className="num">{event.age !== null && <Muted>{days(event.age)}</Muted>}</td>
      )}
      <td className="num">
        <Amount value={event.balance} />
        {isNarrow && event.setAside > 0 && <SetAside amount={event.setAside} />}
      </td>
      {!isNarrow && <DashCell amount={event.setAside} />}
    </tr>
  );
}
