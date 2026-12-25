import { type ScheduleSuggestion, INCOME_CATEGORY_ID } from '@budget/core';
import { Alert, Button, Flex, Spin, Tag, Typography } from 'antd';
import { useState } from 'react';
import { client, unwrap } from '../../api.ts';
import { SlideIn } from '../../components/SlideIn.tsx';
import { updateList } from '../../cache.ts';
import { frequencyLabel } from '../../labels.ts';
import { formatDate } from '../../format.ts';
import { useOptimistic, useScheduleSuggestions } from '../../queries.ts';
import { Amount, Muted } from '../../ui.tsx';
import { type RecurringInput, RecurringForm } from './RecurringForm.tsx';

/** A schedule to start from a suggestion; its next date follows on from the last payment. */
export const scheduleFromSuggestion = (suggestion: ScheduleSuggestion): RecurringInput => ({
  name: suggestion.name,
  frequency: suggestion.frequency,
  categoryId: suggestion.categoryId,
  query: suggestion.query,
  amount: suggestion.amount,
  anchorDate: suggestion.lastDate,
  nextDate: null,
  isSalary: suggestion.amount > 0 && suggestion.categoryId === INCOME_CATEGORY_ID,
});

/** Payments that look like they repeat, each with a way to schedule it or stop suggesting it. */
export function ScheduleSuggestions({ suggestions }: { suggestions: ScheduleSuggestion[] }) {
  const [creating, setCreating] = useState<ScheduleSuggestion | null>(null);
  const dismiss = useOptimistic({
    mutationFn: (key: string) => unwrap(client.recurring.suggestions.dismiss.$post({ json: { key } })),
    affects: [['recurring', 'suggestions']],
    update: (queryClient, key) => {
      (['recent', 'all'] as const).forEach((scope) => {
        updateList<ScheduleSuggestion>(queryClient, ['recurring', 'suggestions', scope], (list) => list.filter((item) => item.key !== key));
      });
    },
  });
  return (
    <>
      <Flex vertical gap={12}>
        {suggestions.map((suggestion) => (
          <Flex key={suggestion.key} justify="space-between" align="center" gap={8} wrap data-testid={`suggestion-${suggestion.name}`}>
            <Flex vertical gap={2}>
              <Flex gap={6} align="center" wrap>
                <Typography.Text strong>{suggestion.name}</Typography.Text>
                <Tag>{frequencyLabel(suggestion.frequency)}</Tag>
                <Amount value={suggestion.amount} />
                {!suggestion.fixedAmount && <Muted small>(varies)</Muted>}
              </Flex>
              <Muted small>
                {suggestion.count} payments since {formatDate(suggestion.firstDate)}, last on {formatDate(suggestion.lastDate)}. Next
                expected {formatDate(suggestion.nextDate)}.
              </Muted>
            </Flex>
            <Flex gap={4}>
              <Button
                size="small"
                type="primary"
                onClick={() => {
                  setCreating(suggestion);
                }}
              >
                Schedule it
              </Button>
              <Button
                size="small"
                aria-label={`Dismiss ${suggestion.name}`}
                onClick={() => {
                  dismiss.mutate(suggestion.key);
                }}
              >
                Not a schedule
              </Button>
            </Flex>
          </Flex>
        ))}
      </Flex>
      <SlideIn
        open={creating !== null}
        onClose={() => {
          setCreating(null);
        }}
        title="Add scheduled transaction"
        width={560}
      >
        {creating && (
          <RecurringForm
            series={null}
            initial={scheduleFromSuggestion(creating)}
            onDone={() => {
              setCreating(null);
            }}
          />
        )}
      </SlideIn>
    </>
  );
}

/** Looks through every transaction for payments that repeat without a schedule. `onClosed` is called once it has slid away. */
export function FindSchedules({ onClosed }: { onClosed: () => void }) {
  const [open, setOpen] = useState(true);
  const suggestions = useScheduleSuggestions('all');
  return (
    <SlideIn
      open={open}
      onClose={() => {
        setOpen(false);
      }}
      onClosed={onClosed}
      title="Possible scheduled transactions"
      width={640}
    >
      <Flex vertical gap={12}>
        <Muted>
          Payments to the same payee, for about the same amount, at a regular gap of a week to a year, at least three times, that haven’t
          stopped and have no schedule yet.
        </Muted>
        {suggestions.error && <Alert type="error" title={suggestions.error.message} />}
        {suggestions.isPending ? (
          <Spin />
        ) : suggestions.data?.length === 0 ? (
          <Muted>Nothing new found. Every repeating payment has a schedule.</Muted>
        ) : (
          suggestions.data && <ScheduleSuggestions suggestions={suggestions.data} />
        )}
      </Flex>
    </SlideIn>
  );
}
