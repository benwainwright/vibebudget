import { formatMonth, monthOf, toIsoDate, type ExpectedPayment } from '@budget/core';
import { Alert, Card, Flex, Skeleton, Typography } from 'antd';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { UpcomingPayments } from '../../components/UpcomingPayments.tsx';
import { useUpcoming } from '../../queries.ts';
import { CardTitle, Muted, PageHeader, SelectField, TextField } from '../../ui.tsx';
import { rangeProblem, UPCOMING_PRESETS, upcomingRange, type UpcomingPreset, type UpcomingRange } from '../../upcomingRange.ts';

const CUSTOM = 'custom';

/** Scheduled payments as far ahead as you like, each of which can be changed. The home page shows only the next week's. */
export function ComingUpPage() {
  const [params, setParams] = useSearchParams();
  const range = upcomingRange(params);
  // Dates that can't be shown yet, such as while a year is being typed. The list stays as it was meanwhile.
  const [draft, setDraft] = useState<UpcomingRange | null>(null);
  const shown = draft ?? range;
  const upcoming = useUpcoming(range);

  const pickPreset = (preset: UpcomingPreset) => {
    setDraft(null);
    setParams({ range: preset }, { replace: true });
  };
  const pickDates = (change: Partial<UpcomingRange>) => {
    const { from, to } = { ...shown, ...change };
    if (rangeProblem({ from, to }, toIsoDate(new Date())) !== null) {
      setDraft({ from, to });
      return;
    }
    setDraft(null);
    setParams({ from, to }, { replace: true });
  };

  const months = new Map<string, ExpectedPayment[]>();
  for (const payment of upcoming.data ?? []) {
    const month = monthOf(payment.date);
    months.set(month, [...(months.get(month) ?? []), payment]);
  }

  return (
    <Flex vertical gap={16}>
      <PageHeader title="Coming up" extra={<Link to="/settings/scheduled">Scheduled transactions</Link>} />
      <Muted>Changing a payment here changes just that one. Later ones stay as scheduled.</Muted>
      <Flex vertical gap={4}>
        <Flex gap={12} wrap>
          <SelectField<UpcomingPreset | typeof CUSTOM>
            label="Show"
            value={range.preset ?? CUSTOM}
            onChange={(value) => value !== CUSTOM && pickPreset(value as UpcomingPreset)}
            options={[
              ...UPCOMING_PRESETS.map(({ value, label }) => ({ value, label })),
              ...(range.preset ? [] : [{ value: CUSTOM, label: 'Your own dates' } as const]),
            ]}
            style={{ flex: '1 1 200px', maxWidth: 400 }}
          />
          <Flex gap={12} style={{ flex: '1 1 280px', maxWidth: 400 }}>
            <TextField
              label="From"
              type="date"
              value={shown.from}
              onChange={(from) => {
                pickDates({ from });
              }}
              style={{ flex: 1, minWidth: 0 }}
            />
            <TextField
              label="To"
              type="date"
              value={shown.to}
              onChange={(to) => {
                pickDates({ to });
              }}
              style={{ flex: 1, minWidth: 0 }}
            />
          </Flex>
        </Flex>
        {draft && <Typography.Text type="danger">{rangeProblem(draft, toIsoDate(new Date()))}</Typography.Text>}
      </Flex>
      {upcoming.error && <Alert type="error" title={upcoming.error.message} />}
      {upcoming.isPending && <Skeleton active />}
      {upcoming.data?.length === 0 && <Muted>Nothing is scheduled between these dates.</Muted>}
      <Flex vertical gap={16} data-testid="coming-up">
        {[...months].map(([month, payments]) => (
          <Card key={month} title={<CardTitle>{formatMonth(month)}</CardTitle>}>
            <UpcomingPayments payments={payments} />
          </Card>
        ))}
      </Flex>
    </Flex>
  );
}
