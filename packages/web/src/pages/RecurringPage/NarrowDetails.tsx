import { hasText, type RecurringSummary } from '@budget/core';
import { Flex } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { NarrowLastSeen } from './NarrowLastSeen.tsx';
import { NextDue } from './NextDue.tsx';
import { ScheduleButtons } from './ScheduleButtons.tsx';
import type { Schedules } from './useRecurringPage.ts';

interface NarrowDetailsProperties {
  readonly series: RecurringSummary;
  readonly schedules: Schedules;
}

export function NarrowDetails({ series, schedules }: NarrowDetailsProperties) {
  return (
    <Flex gap={8} align="end" justify="space-between">
      <div style={{ minWidth: 0 }}>
        {hasText(series.nextDue) && (
          <Flex gap={6} align="baseline">
            <span style={{ flexShrink: 0 }}>
              <Muted small>Next</Muted>
            </span>
            <NextDue series={series} today={schedules.today} />
          </Flex>
        )}
        <NarrowLastSeen series={series} />
      </div>
      <ScheduleButtons series={series} {...schedules} />
    </Flex>
  );
}
