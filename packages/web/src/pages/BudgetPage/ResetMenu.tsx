import { Button } from 'antd';
import { DropMenu } from '#src/components/core/DropMenu.tsx';
import { UndoOutlined, DownOutlined } from '@ant-design/icons';
import type { useBudgetActions } from './BudgetActions/useBudgetActions.ts';

type ResetMenuProperties = Readonly<Pick<ReturnType<typeof useBudgetActions>, 'setConfirming'>>;

export function ResetMenu({ setConfirming }: ResetMenuProperties) {
  return (
    <DropMenu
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
      <Button icon={<UndoOutlined aria-hidden />} aria-label="Reset">
        <span className="hide-narrow">Reset</span>
        <DownOutlined aria-hidden style={{ fontSize: '0.625rem' }} />
      </Button>
    </DropMenu>
  );
}
