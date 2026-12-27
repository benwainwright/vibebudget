import { MoreOutlined } from '@ant-design/icons';
import { Button, Dropdown, Popover } from 'antd';
import { ConfirmBubble } from '#src/components/DeleteButton/ConfirmBubble.tsx';
import { RowContextMenu } from '#src/components/RowMenu/RowContextMenu.tsx';
import type { MoreItem } from './more-item.ts';
import { useMoreMenu } from './useMoreMenu.ts';

interface MoreMenuProperties {
  readonly name: string;
  readonly items: readonly MoreItem[];
  readonly disabled?: boolean;
}

export function MoreMenu({ name, items, disabled = false }: MoreMenuProperties) {
  const { asked, setAsked, closeBubble, menuItems } = useMoreMenu(items);
  return (
    <Popover
      open={asked !== null}
      onOpenChange={closeBubble}
      trigger="click"
      placement="bottomRight"
      content={
        asked && (
          <ConfirmBubble
            {...asked}
            onClose={() => {
              setAsked(null);
            }}
          />
        )
      }
    >
      <span>
        <Dropdown trigger={['click']} placement="bottomRight" disabled={disabled} menu={{ items: menuItems.map((item) => ({ ...item })) }}>
          <Button type="text" icon={<MoreOutlined aria-hidden />} aria-label={`More for ${name}`} disabled={disabled} />
        </Dropdown>
        {!disabled && <RowContextMenu items={menuItems} />}
      </span>
    </Popover>
  );
}
