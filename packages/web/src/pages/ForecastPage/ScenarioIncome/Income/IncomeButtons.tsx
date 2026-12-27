import { EditOutlined, RollbackOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { DeleteButton } from '#src/components/DeleteButton/DeleteButton.tsx';
import type { IncomeProperties } from './Income.tsx';

type IncomeButtonsProperties = Readonly<Pick<IncomeProperties, 'onPutBack' | 'name' | 'onEdit' | 'onRemove'>>;

export function IncomeButtons({ onPutBack, name, onEdit, onRemove }: IncomeButtonsProperties) {
  const buttons = [
    { onClick: onPutBack, icon: <RollbackOutlined aria-hidden />, label: `Put ${name} back`, title: 'Put back as in your budget' },
    { onClick: onEdit, icon: <EditOutlined aria-hidden />, label: `Edit ${name}`, title: 'Edit' },
  ];
  return (
    <>
      {buttons.map(
        ({ onClick, icon, label, title }) =>
          onClick && <Button key={title} type="text" icon={icon} aria-label={label} title={title} onClick={onClick} />,
      )}
      {onRemove && <DeleteButton label={`Delete ${name}`} warning={`Delete ${name} from this scenario?`} onConfirm={onRemove} />}
    </>
  );
}
