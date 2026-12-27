import { MoreOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { DropMenu } from '#src/components/core/DropMenu.tsx';
import { ConfirmBubble } from '#src/components/core/DeleteButton/ConfirmBubble.tsx';
import { PopUp } from '#src/components/core/PopUp/PopUp.tsx';
import { RowContextMenu } from '#src/components/core/RowMenu/RowContextMenu.tsx';
import styles from './MoreMenu.module.css';
import type { MoreItem } from './more-item.ts';
import { useMoreMenu } from './useMoreMenu.ts';

interface MoreMenuProperties {
  readonly name: string;
  readonly items: readonly MoreItem[];
  readonly disabled?: boolean;
}

export function MoreMenu({ name, items, disabled = false }: MoreMenuProperties) {
  const { opener, hasMouse, asked, stopAsking, closeBubble, menuItems } = useMoreMenu(items);
  return (
    <PopUp
      label={`Delete ${name}`}
      isOpen={asked !== null}
      setIsOpen={closeBubble}
      opener={opener}
      placement="bottomRight"
      content={asked && <ConfirmBubble {...asked} onClose={stopAsking} />}
    >
      <span className={hasMouse ? styles['onlyByKeyboard'] : undefined}>
        <DropMenu placement="bottomRight" disabled={disabled} menu={{ items: menuItems.map((item) => ({ ...item })) }}>
          <Button ref={opener} type="text" icon={<MoreOutlined aria-hidden />} aria-label={`More for ${name}`} disabled={disabled} />
        </DropMenu>
        {!disabled && <RowContextMenu items={menuItems} />}
      </span>
    </PopUp>
  );
}
