import { useScheduleSuggestions } from '../../../queries/use-queries.ts';
import { addDays, toIsoDate } from '@budget/core';
import { Card, Flex } from 'antd';
import { CardTitle } from '../../../components/CardTitle/CardTitle.tsx';
import { Link } from 'react-router';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { ScheduleSuggestions } from '../../../components/ScheduleSuggestions/ScheduleSuggestions.tsx';

const NEW_DAYS = 14;

export function PossibleSchedules() {
  const suggestions = useScheduleSuggestions('recent');
  const since = addDays(toIsoDate(new Date()), -NEW_DAYS);
  const recent = (suggestions.data ?? []).filter((suggestion) => suggestion.lastDate >= since);
  if (recent.length === 0) return null;
  return (
    <Card title={<CardTitle>Possible scheduled transactions</CardTitle>} extra={<Link to="/settings/scheduled">Scheduled</Link>}>
      <Flex vertical gap={12}>
        <Muted small>These recent payments look like they repeat.</Muted>
        <ScheduleSuggestions suggestions={recent} />
      </Flex>
    </Card>
  );
}
