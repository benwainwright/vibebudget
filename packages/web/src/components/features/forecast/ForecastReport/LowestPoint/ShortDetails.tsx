import type { Forecast } from '@budget/core';
import { Flex } from 'antd';
import { formatDate, money } from '#src/lib/format.ts';

interface ShortDetailsProperties {
  readonly forecast: Forecast;
  readonly firstShortDay: string;
}

export function ShortDetails({ forecast, firstShortDay }: ShortDetailsProperties) {
  const { lowest, firstEmptyDay, shortPayments } = forecast;
  const isEmpty = firstEmptyDay !== null;
  const payments = shortPayments.filter((event) => !isEmpty || event.balance + event.setAside < 0);
  return (
    <Flex vertical gap={4}>
      <span>
        At its lowest, on {formatDate(lowest.date)}, you’d be {money(-lowest.balance)} short
        {lowest.setAside > 0 ? `, with ${money(lowest.setAside)} set aside` : ''}.
      </span>
      {isEmpty && firstShortDay < firstEmptyDay && (
        <span>
          You’d be using money set aside for longer targets from {formatDate(firstShortDay)}.
        </span>
      )}
      {payments.length > 0 && (
        <span>
          {isEmpty ? 'Payments that couldn’t be covered' : 'Payments that would use it'}:{' '}
          {payments
            .map((event) => `${event.name} on ${formatDate(event.date)} (${money(-event.amount)})`)
            .join(', ')}
          .
        </span>
      )}
    </Flex>
  );
}
