import type { Forecast } from '@budget/core';
import { Muted } from '../../Muted/Muted.tsx';
import { formatDate, money, dayMonth } from '../../../lib/format.ts';
import { Alert, Flex } from 'antd';

interface LowestPointProperties {
  readonly forecast: Forecast;
}

export function LowestPoint({ forecast }: LowestPointProperties) {
  const { lowest, firstShortDay, firstEmptyDay } = forecast;
  if (firstShortDay === null) {
    return (
      <Muted>
        At its lowest in the days shown, on {formatDate(lowest.date)}, you’d have {money(lowest.balance)} on hand
        {lowest.setAside > 0 ? `, and ${money(lowest.setAside)} more set aside for longer targets` : ''}.
      </Muted>
    );
  }
  const isEmpty = firstEmptyDay !== null;
  const payments = forecast.shortPayments.filter((event) => !isEmpty || event.balance + event.setAside < 0);
  return (
    <Alert
      type={isEmpty ? 'error' : 'warning'}
      showIcon
      title={
        isEmpty
          ? `Money runs out on ${formatDate(firstEmptyDay)}`
          : `You’d need money set aside for longer targets on ${formatDate(firstShortDay)}`
      }
      description={
        <Flex vertical gap={4}>
          <span>
            At its lowest, on {formatDate(lowest.date)}, you’d be {money(-lowest.balance)} short
            {lowest.setAside > 0 ? `, with ${money(lowest.setAside)} set aside` : ''}.
          </span>
          {isEmpty && firstShortDay < firstEmptyDay && (
            <span>You’d be using money set aside for longer targets from {formatDate(firstShortDay)}.</span>
          )}
          {payments.length > 0 && (
            <span>
              {isEmpty ? 'Payments that couldn’t be covered' : 'Payments that would use it'}:{' '}
              {payments.map((event) => `${event.name} on ${dayMonth(event.date)} (${money(-event.amount)})`).join(', ')}.
            </span>
          )}
        </Flex>
      }
    />
  );
}
