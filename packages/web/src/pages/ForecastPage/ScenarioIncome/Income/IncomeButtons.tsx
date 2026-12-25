import { DeleteOutlined, EditOutlined, RollbackOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { IncomeProperties } from './Income.tsx';

type IncomeButtonsProperties = Readonly<Pick<IncomeProperties, 'onPutBack' | 'name' | 'onEdit' | 'onRemove'>>;

export function IncomeButtons({ onPutBack, name, onEdit, onRemove }: IncomeButtonsProperties) {
  const buttons = [
    { onClick: onPutBack, icon: <RollbackOutlined aria-hidden />, label: `Put ${name} back`, title: 'Put back as in your budget' },
    { onClick: onEdit, icon: <EditOutlined aria-hidden />, label: `Change ${name}`, title: 'Change' },
    { onClick: onRemove, icon: <DeleteOutlined aria-hidden />, label: `Remove ${name}`, title: 'Remove' },
  ];
  return buttons.map(
    ({ onClick, icon, label, title }) =>
      onClick && <Button key={title} type="text" size="small" icon={icon} aria-label={label} title={title} onClick={onClick} />,
  );
}
