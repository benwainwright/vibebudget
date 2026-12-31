import type { ScheduleSuggestion } from '@budget/core';
import { Flex, Typography, Tag } from 'antd';
import { describeFrequencyLabel } from '#src/lib/labels.ts';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatDate } from '#src/lib/format.ts';

interface SuggestionTextProperties {
  readonly suggestion: ScheduleSuggestion;
}

export function SuggestionText({ suggestion }: SuggestionTextProperties) {
  return (
    <Flex vertical gap={2}>
      <Flex gap={6} align="center" wrap>
        <Typography.Text strong>{suggestion.name}</Typography.Text>
        <Tag>{describeFrequencyLabel(suggestion.frequency)}</Tag>
        <Amount value={suggestion.amount} />
        {!suggestion.fixedAmount && <Muted small>(varies)</Muted>}
      </Flex>
      <Muted small>
        {suggestion.count} payments since {formatDate(suggestion.firstDate)}, last on {formatDate(suggestion.lastDate)}. Next expected{' '}
        {formatDate(suggestion.nextDate)}.
      </Muted>
    </Flex>
  );
}
