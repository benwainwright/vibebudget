import { nameTip } from '#src/lib/tip.ts';
import { EditOutlined, RollbackOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { DeleteButton } from '#src/components/core/DeleteButton/DeleteButton.tsx';
import type { IncomeProperties } from './Income.tsx';

type IncomeButtonsProperties = Readonly<
  Pick<IncomeProperties, 'onPutBack' | 'name' | 'onEdit' | 'onRemove'>
>;

export function IncomeButtons({ onPutBack, name, onEdit, onRemove }: IncomeButtonsProperties) {
  const buttons = [
    { onClick: onPutBack, icon: <RollbackOutlined aria-hidden />, label: `Put ${name} back` },
    { onClick: onEdit, icon: <EditOutlined aria-hidden />, label: `Edit ${name}` },
  ];
  return (
    <>
      {buttons.map(
        ({ onClick, icon, label }) =>
          onClick && (
            <Button key={label} type="text" icon={icon} {...nameTip(label)} onClick={onClick} />
          ),
      )}
      {onRemove && (
        <DeleteButton
          label={`Delete ${name}`}
          warning={`Delete ${name} from this scenario?`}
          onConfirm={onRemove}
        />
      )}
    </>
  );
}
