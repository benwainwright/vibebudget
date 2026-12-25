import { useState } from 'react';
import { useScheduleSuggestions } from '../../queries/use-queries.ts';
import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { Flex, Alert, Spin } from 'antd';
import { Muted } from '../Muted/Muted.tsx';
import { ScheduleSuggestions } from '../ScheduleSuggestions/ScheduleSuggestions.tsx';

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
