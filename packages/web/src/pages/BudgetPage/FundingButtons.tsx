import { ConnectedButton } from '#src/components/core/ConnectedButton.tsx';
import { SyncOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { ResetMenu } from './ResetMenu.tsx';
import type { useBudgetActions } from './BudgetActions/useBudgetActions.ts';

interface FundingButtonsProperties extends Pick<ReturnType<typeof useBudgetActions>, 'rebudget' | 'auto' | 'setConfirming'> {
  readonly isDisabled: boolean;
}

export function FundingButtons({ rebudget, auto, setConfirming, isDisabled }: Readonly<FundingButtonsProperties>) {
  return (
    <>
      <ConnectedButton
        icon={<SyncOutlined aria-hidden />}
        loading={rebudget.isPending}
        disabled={isDisabled || auto.isPending}
        onClick={() => {
          setConfirming('rebudget');
        }}
        explains="Takes back what’s available this month and assigned in later ones, then runs auto budget"
      >
        Re-budget
      </ConnectedButton>
      <ConnectedButton
        icon={<ThunderboltOutlined aria-hidden />}
        loading={auto.isPending}
        disabled={isDisabled || rebudget.isPending}
        onClick={() => {
          auto.mutate();
        }}
        explains="Funds scheduled payments, then targets, one pay period at a time until the money runs out"
      >
        Auto budget
      </ConnectedButton>
      <ResetMenu setConfirming={setConfirming} isDisabled={isDisabled} />
    </>
  );
}
