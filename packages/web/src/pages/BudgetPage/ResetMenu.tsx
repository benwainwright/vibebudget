import { Button } from 'antd';
import { DropMenu } from '#src/components/core/DropMenu.tsx';
import { UndoOutlined, DownOutlined } from '@ant-design/icons';
import type { useBudgetActions } from './BudgetActions/useBudgetActions.ts';

interface ResetMenuProperties extends Pick<ReturnType<typeof useBudgetActions>, 'setConfirming'> {
  readonly isDisabled: boolean;
}

export function ResetMenu({ setConfirming, isDisabled }: Readonly<ResetMenuProperties>) {
  return (
    <DropMenu
      disabled={isDisabled}
      menu={{
        items: [
          {
            key: 'assigned',
            label: 'Reset assigned',
            onClick: () => {
              setConfirming('assigned');
            },
          },
          {
            key: 'available',
            label: 'Reset available',
            onClick: () => {
              setConfirming('available');
            },
          },
        ],
      }}
    >
      <Button icon={<UndoOutlined aria-hidden />} aria-label="Reset" disabled={isDisabled}>
        <span className="hide-narrow">Reset</span>
        <DownOutlined aria-hidden style={{ fontSize: '0.625rem' }} />
      </Button>
    </DropMenu>
  );
}
