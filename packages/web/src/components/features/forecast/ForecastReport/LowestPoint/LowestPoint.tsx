import type { Forecast } from '@budget/core';
import { Notice } from '#src/components/core/Notice.tsx';
import { formatDate, money } from '#src/lib/format.ts';
import { Muted } from '#src/components/core/Muted.tsx';
import { ShortDetails } from './ShortDetails.tsx';

interface LowestPointProperties {
  readonly forecast: Forecast;
}

export function LowestPoint({ forecast }: LowestPointProperties) {
  const { lowest, firstShortDay, firstEmptyDay } = forecast;
  if (firstShortDay === null) {
    return (
      <Muted>
        At its lowest in the days shown, on {formatDate(lowest.date)}, you’d have{' '}
        {money(lowest.balance)} on hand
        {lowest.setAside > 0
          ? `, and ${money(lowest.setAside)} more set aside for longer targets`
          : ''}
        .
      </Muted>
    );
  }
  const title =
    firstEmptyDay === null
      ? `You’d need money set aside for longer targets on ${formatDate(firstShortDay)}`
      : `Money runs out on ${formatDate(firstEmptyDay)}`;
  return (
    <Notice
      kind="standing"
      type={firstEmptyDay === null ? 'warning' : 'error'}
      showIcon
      title={title}
      description={<ShortDetails forecast={forecast} firstShortDay={firstShortDay} />}
    />
  );
}
