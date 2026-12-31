import { addTip } from '#src/lib/tip.ts';
import { Button } from 'antd';
import { pickDefined } from '@budget/core';
import { HolderOutlined } from '@ant-design/icons';
import { useDragHandle } from './useDragHandle.ts';

interface DragHandleProperties {
  readonly name: string;
  readonly disabled?: boolean;
}

export function DragHandle({ name, disabled }: DragHandleProperties) {
  const { attributes, listeners, setActivatorNodeRef, onKeyDown } = useDragHandle(name);
  return (
    <Button
      {...pickDefined({ ref: setActivatorNodeRef, disabled })}
      type="text"
      size="small"
      icon={<HolderOutlined aria-hidden />}
      {...attributes}
      {...(disabled === true ? {} : listeners)}
      aria-label={`Move ${name}`}
      aria-roledescription="drag handle"
      {...addTip('Drag to move, or use the arrow keys')}

      style={{ cursor: disabled === true ? undefined : 'grab', touchAction: 'none' }}
      onKeyDown={onKeyDown}
    />
  );
}
