import {
  CheckSquareOutlined,
  DownOutlined,
  MinusSquareOutlined,
  RightOutlined,
} from '@ant-design/icons';
import type { RowMenuItem } from '#src/components/core/RowMenu/useRowMenu.ts';
import type { TransfersRowProperties } from './TransfersRow.tsx';

interface TransfersMenuInput extends Pick<
  TransfersRowProperties,
  'transfers' | 'open' | 'onToggle'
> {
  readonly isAllChosen: boolean;
  readonly toggleAll: () => void;
}

export const transfersMenu = ({
  transfers,
  open,
  onToggle,
  isAllChosen,
  toggleAll,
}: Readonly<TransfersMenuInput>): RowMenuItem[] => [
  open
    ? {
        key: 'show',
        icon: <RightOutlined aria-hidden />,
        label: 'Hide these transfers',
        onClick: onToggle,
      }
    : {
        key: 'show',
        icon: <DownOutlined aria-hidden />,
        label: 'Show these transfers',
        onClick: onToggle,
      },
  isAllChosen
    ? {
        key: 'choose',
        icon: <MinusSquareOutlined aria-hidden />,
        label: 'Choose none of them',
        onClick: toggleAll,
      }
    : {
        key: 'choose',
        icon: <CheckSquareOutlined aria-hidden />,
        label: `Choose all ${String(transfers.length)}`,
        onClick: toggleAll,
      },
];
