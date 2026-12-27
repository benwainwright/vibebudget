import { tip } from '#src/lib/tip.ts';
import { Button } from 'antd';
import { SyncOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { ResetMenu } from './ResetMenu.tsx';
import type { useBudgetActions } from './BudgetActions/useBudgetActions.ts';

type FundingButtonsProperties = Readonly<
  Pick<ReturnType<typeof useBudgetActions>, 'rebudget' | 'auto' | 'setConfirming'>
>;

export function FundingButtons({ rebudget, auto, setConfirming }: FundingButtonsProperties) {
  return (
    <>
      <Button
        icon={<SyncOutlined aria-hidden />}
        loading={rebudget.isPending}
        disabled={auto.isPending}
        onClick={() => {
          setConfirming('rebudget');
        }}
        {...tip('Resets what’s available this month, then runs auto budget')}
      >
        Re-budget
      </Button>
      <Button
        icon={<ThunderboltOutlined aria-hidden />}
        loading={auto.isPending}
        disabled={rebudget.isPending}
        onClick={() => {
          auto.mutate();
        }}
        {...tip(
          'Funds scheduled payments, then targets, one pay period at a time until the money runs out',
        )}
      >
        Auto budget
      </Button>
      <ResetMenu setConfirming={setConfirming} />
    </>
  );
}
