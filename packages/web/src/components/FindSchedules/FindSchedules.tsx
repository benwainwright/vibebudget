import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { Flex, Alert, Spin } from 'antd';
import { Muted } from '../Muted/Muted.tsx';
import { ScheduleSuggestions } from '../ScheduleSuggestions/ScheduleSuggestions.tsx';
import { useFindSchedules } from './useFindSchedules.ts';

interface FindSchedulesProperties {
  readonly onClosed: () => void;
}

export function FindSchedules({ onClosed }: FindSchedulesProperties) {
  const { open, setOpen, suggestions } = useFindSchedules();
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
