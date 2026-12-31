import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Flex } from 'antd';
import { FindSchedules } from '#src/components/features/scheduled-payments/FindSchedules/FindSchedules.tsx';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';
import { SwitchField } from '#src/components/core/SwitchField.tsx';
import { ScheduleEditor } from './ScheduleEditor.tsx';
import { ScheduleHeader } from './ScheduleHeader.tsx';
import { ScheduleTable } from './ScheduleTable.tsx';
import { useRecurringPage } from './useRecurringPage.ts';

export function RecurringPage() {
  const schedules = useRecurringPage();
  const { recurring, isFinding, setIsFinding, isShowingInactive, setIsShowingInactive } = schedules;
  return (
    <Flex vertical gap={16}>
      <ScheduleHeader {...schedules} />
      <HowThisWorks>
        Bills, subscriptions, wages and one-off payments you expect. Transactions that match are linked to them, past ones included, and
        given their category if they have none. If two could match, the higher one wins. Auto budget funds the payments due before your next
        pay day.
      </HowThisWorks>
      {recurring.isLoadingError && <LoadFailed what="your scheduled payments" />}
      <SwitchField
        label="Show inactive"
        description="Payments with nothing more due, such as ones that have ended."
        checked={isShowingInactive}
        onChange={setIsShowingInactive}
      />
      {!recurring.isLoadingError && <ScheduleTable schedules={schedules} />}
      <ScheduleEditor {...schedules} />
      {isFinding && (
        <FindSchedules
          onClosed={() => {
            setIsFinding(false);
          }}
        />
      )}
    </Flex>
  );
}
