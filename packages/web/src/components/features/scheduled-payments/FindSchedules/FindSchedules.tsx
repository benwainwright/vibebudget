import { Loading } from '#src/components/core/Loading.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { Flex } from 'antd';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { ScheduleSuggestions } from '#src/components/domain/payments/ScheduleSuggestions/ScheduleSuggestions.tsx';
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
      title="Possible scheduled payments"
      isWide
    >
      <Flex vertical gap={12}>
        <HowThisWorks>
          Payments to the same payee, for about the same amount, at a regular gap of a week to a
          year, at least three times, that haven’t stopped and have no schedule yet.
        </HowThisWorks>
        {suggestions.error && <LoadFailed what="possible scheduled payments" />}
        {suggestions.isPending && <Loading />}
        {suggestions.data?.length === 0 && (
          <Muted>Nothing new found. Every repeating payment is already scheduled.</Muted>
        )}
        {suggestions.data && suggestions.data.length > 0 && (
          <ScheduleSuggestions suggestions={suggestions.data} />
        )}
      </Flex>
    </SlideIn>
  );
}
