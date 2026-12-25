import { hasText, type RecurringSummary } from '@budget/core';
import { Flex } from 'antd';
import { Muted } from '#src/components/Muted.tsx';
import { LastSeen } from './LastSeen.tsx';
import { NextDue } from './NextDue.tsx';
import { ScheduleButtons } from './ScheduleButtons.tsx';
import type { Schedules } from './useRecurringPage.ts';

interface NarrowDetailsProperties {
  readonly series: RecurringSummary;
  readonly schedules: Schedules;
}

export function NarrowDetails({ series, schedules }: NarrowDetailsProperties) {
  return (
    <Flex gap={16} wrap align="end" style={{ marginTop: 6 }}>
      <LastSeen series={series} />
      {hasText(series.nextDue) && (
        <div>
          <Muted small>Next due</Muted>
          <NextDue series={series} today={schedules.today} />
        </div>
      )}
      <div style={{ marginLeft: 'auto' }}>
        <ScheduleButtons series={series} {...schedules} />
      </div>
    </Flex>
  );
}
