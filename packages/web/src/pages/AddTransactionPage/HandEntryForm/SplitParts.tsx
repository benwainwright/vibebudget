import { hasText } from '@budget/core';
import { Flex, Typography } from 'antd';
import { PartCard } from './PartCard.tsx';
import type { HandEntry } from './useHandEntryForm.ts';

export function SplitParts(entry: Readonly<HandEntry>) {
  const { parts, problems } = entry;
  return (
    <Flex vertical gap={12}>
      <Typography.Text strong>Split between</Typography.Text>
      {parts.map((part, index) => (
        <PartCard key={index} {...entry} index={index} part={part} />
      ))}
      <Typography.Text type={hasText(problems.left) ? 'danger' : 'secondary'} data-testid="split-left">
        {problems.left ?? 'The parts add up'}
      </Typography.Text>
    </Flex>
  );
}
