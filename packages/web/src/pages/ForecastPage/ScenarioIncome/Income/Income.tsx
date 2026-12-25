import { Flex, Typography, Button } from 'antd';
import { money } from '../../../../lib/format.ts';
import { Muted } from '../../../../components/Muted/Muted.tsx';
import { RollbackOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';

export function Income({
  name,
  amount,
  detail,
  changed = false,
  gone = false,
  onEdit,
  onRemove,
  onPutBack,
}: {
  name: string;
  amount: number | null;
  detail: string;
  changed?: boolean;
  gone?: boolean;
  onEdit?: (() => void) | undefined;
  onRemove?: (() => void) | undefined;
  onPutBack?: (() => void) | undefined;
}) {
  return (
    <div className={changed || gone ? 'scenario-income scenario-changed' : 'scenario-income'} data-testid={`income-${name}`}>
      <Flex vertical style={{ minWidth: 0, flex: 1 }}>
        <Typography.Text delete={gone}>
          {name} <strong>{amount === null ? 'any amount' : money(amount)}</strong>
        </Typography.Text>
        <Muted small>{detail}</Muted>
      </Flex>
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
    </div>
  );
}
