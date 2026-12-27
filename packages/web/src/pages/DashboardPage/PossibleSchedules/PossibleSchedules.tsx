import { Flex } from 'antd';
import { Link } from 'react-router';
import { Muted } from '#src/components/core/Muted.tsx';
import { ScheduleSuggestions } from '#src/components/domain/payments/ScheduleSuggestions/ScheduleSuggestions.tsx';
import { DashboardCard } from '#src/pages/DashboardPage/DashboardCard/DashboardCard.tsx';
import { usePossibleSchedules } from './usePossibleSchedules.ts';

export function PossibleSchedules() {
  const { recent } = usePossibleSchedules();
  if (recent.length === 0) {
    return null;
  }
  return (
    <DashboardCard
      title="Possible scheduled payments"
      extra={<Link to="/settings/scheduled">Scheduled</Link>}
    >
      <Flex vertical gap={12}>
        <Muted small>These recent payments look like they repeat.</Muted>
        <ScheduleSuggestions suggestions={recent} />
      </Flex>
    </DashboardCard>
  );
}
