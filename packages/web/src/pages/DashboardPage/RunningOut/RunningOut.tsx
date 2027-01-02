import { Flex } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatDays } from '#src/lib/format.ts';
import { DashboardCard } from '#src/pages/DashboardPage/DashboardCard/DashboardCard.tsx';
import { RunningOutLine } from './RunningOutLine.tsx';
import { useRunningOut } from './useRunningOut.ts';

export function RunningOut() {
  const { month, daysLeft, paces } = useRunningOut();
  if (paces.length === 0) {
    return null;
  }
  return (
    <DashboardCard title="Running out early" extra={<Muted small>{formatDays(daysLeft)} left this month</Muted>}>
      <Flex component="ul" className="plain-list" vertical gap={12} data-testid="running-out">
        {paces.map((pace) => (
          <RunningOutLine key={pace.categoryId} pace={pace} month={month} />
        ))}
      </Flex>
    </DashboardCard>
  );
}
