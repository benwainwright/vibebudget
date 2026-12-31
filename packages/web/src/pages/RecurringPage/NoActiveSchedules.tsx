import { Button } from 'antd';
import { EmptyPage } from '#src/components/core/EmptyPage.tsx';
import type { Schedules } from './useRecurringPage.ts';

type NoActiveSchedulesProperties = Readonly<Pick<Schedules, 'setIsShowingInactive'>>;

export function NoActiveSchedules({ setIsShowingInactive }: NoActiveSchedulesProperties) {
  return (
    <EmptyPage
      action={
        <Button
          onClick={() => {
            setIsShowingInactive(true);
          }}
        >
          Show inactive payments
        </Button>
      }
    >
      None of your scheduled payments has anything more due.
    </EmptyPage>
  );
}
