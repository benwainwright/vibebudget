import type { ScheduleSuggestion } from '@budget/core';
import { useState } from 'react';
import { useOptimistic } from '../../queries/useOptimistic.ts';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { updateList } from '../../cache/lists.ts';
import { Flex, Typography, Tag, Button } from 'antd';
import { frequencyLabel } from '../../lib/labels.ts';
import { Amount } from '../Amount/Amount.tsx';
import { Muted } from '../Muted/Muted.tsx';
import { formatDate } from '../../lib/format.ts';
import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { RecurringForm } from '../RecurringForm/RecurringForm.tsx';
import { scheduleFromSuggestion } from './schedule-from-suggestion.ts';

export function ScheduleSuggestions({ suggestions }: { suggestions: ScheduleSuggestion[] }) {
  const [creating, setCreating] = useState<ScheduleSuggestion | null>(null);
  const dismiss = useOptimistic({
    mutationFn: (key: string) => unwrap(client.recurring.suggestions.dismiss.$post({ json: { key } })),
    affects: [['recurring', 'suggestions']],
    update: (queryClient, key) => {
      for (const scope of ['recent', 'all'] as const) {
        updateList<ScheduleSuggestion>({
          queryClient,
          queryKey: ['recurring', 'suggestions', scope],
          change: (list) => list.filter((item) => item.key !== key),
        });
      }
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
