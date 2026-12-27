import type { ForecastEvent } from '@budget/core';
import { Tag } from 'antd';
import { money } from '#src/lib/format.ts';
import { FundingTag } from './FundingTag.tsx';
import { SpentReason } from './SpentReason.tsx';

interface EventTagsProperties {
  readonly event: ForecastEvent;
  readonly isShort: boolean;
}

export function EventTags({ event, isShort }: EventTagsProperties) {
  return (
    <>
      {event.late && <Tag color="red">Overdue</Tag>}
      {event.kind === 'target' && <Tag>Target</Tag>}
      {event.kind === 'saving' && (
        <Tag color="blue">{event.amount > 0 ? 'Taken back from saving' : 'Saving'}</Tag>
      )}
      {event.fromSetAside > 0 && (
        <Tag color="blue">{money(event.fromSetAside)} more from set aside</Tag>
      )}
      <FundingTag event={event} />
      {isShort && <Tag color="red">Not enough on hand</Tag>}
      {event.kind === 'scheduled' && event.short > 0 && (
        <Tag color="orange">{money(event.short)} not funded</Tag>
      )}
      <SpentReason event={event} />
    </>
  );
}
