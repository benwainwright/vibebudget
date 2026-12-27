import { MoreOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { RowMenuItem } from '#src/components/core/RowMenu/useRowMenu.ts';
import type { RowContext } from './row-context.ts';

interface MenuButtonProperties {
  readonly payee: string;
  readonly items: readonly RowMenuItem[];
  readonly context: Pick<RowContext, 'onMenu'>;
  readonly className?: string | undefined;
}

export function MenuButton({ payee, items, context, className = '' }: MenuButtonProperties) {
  return (
    <Button
      type="text"
      className={className}
      icon={<MoreOutlined aria-hidden />}
      aria-label={`More for ${payee}`}
      aria-haspopup="menu"
      onClick={(event) => {
        const { left, bottom: top } = event.currentTarget.getBoundingClientRect();
        context.onMenu(items, { left, top });
      }}
    />
  );
}
