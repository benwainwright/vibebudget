import { Button } from 'antd';
import { RollbackOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import type { IncomeProperties } from '../Income.tsx';

type IncomeButtonsProperties = Readonly<Pick<IncomeProperties, 'onPutBack' | 'name' | 'onEdit' | 'onRemove'>>;

export function IncomeButtons({ onPutBack, name, onEdit, onRemove }: IncomeButtonsProperties) {
  return (
    <>
      {onPutBack && (
        <Button
          type="text"
          size="small"
          icon={<RollbackOutlined aria-hidden />}
          aria-label={`Put ${name} back`}
          title="Put back as in your budget"
          onClick={onPutBack}
        />
      )}
      {onEdit && (
        <Button
          type="text"
          size="small"
          icon={<EditOutlined aria-hidden />}
          aria-label={`Change ${name}`}
          title="Change"
          onClick={onEdit}
        />
      )}
      {onRemove && (
        <Button
          type="text"
          size="small"
          icon={<DeleteOutlined aria-hidden />}
          aria-label={`Remove ${name}`}
          title="Remove"
          onClick={onRemove}
        />
      )}
    </>
  );
}
