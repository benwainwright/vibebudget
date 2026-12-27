import { Button } from 'antd';
import { EmptyPage } from '#src/components/core/EmptyPage.tsx';
import type { Schedules } from './useRecurringPage.ts';

type NoSchedulesProperties = Readonly<Pick<Schedules, 'setEditing'>>;

export function NoSchedules({ setEditing }: NoSchedulesProperties) {
  return (
    <EmptyPage
      action={
        <Button
          onClick={() => {
            setEditing('new');
          }}
        >
          Add your first scheduled payment
        </Button>
      }
    >
      Bills, wages and other payments you expect show here once you add them.
    </EmptyPage>
  );
}
