import { hasText, type CategoryExplanation } from '@budget/core';
import { Typography } from 'antd';
import { SCHEDULE_OUTCOMES } from './verdict.tsx';
import { Muted } from '#src/components/Muted.tsx';
import type { useWhyCategory } from './useWhyCategory.ts';

interface ScheduleReasonsProperties extends Pick<ReturnType<typeof useWhyCategory>, 'name'> {
  readonly why: CategoryExplanation;
}

export function ScheduleReasons({ name, why }: Readonly<ScheduleReasonsProperties>) {
  return (
    <li>
      <Typography.Text strong>Schedules: </Typography.Text>
      {why.schedules.length === 0 && 'none match.'}
      <ul>
        {why.schedules.map((schedule) => (
          <li key={schedule.id}>
            “{schedule.name}” ({name(schedule.categoryId)}) {SCHEDULE_OUTCOMES[schedule.outcome]}.
          </li>
        ))}
      </ul>
      {hasText(why.otherLinkedSchedule) && (
        <Muted small>It’s linked to “{why.otherLinkedSchedule}”, which doesn’t come first now. A link, once made, stays.</Muted>
      )}
    </li>
  );
}
