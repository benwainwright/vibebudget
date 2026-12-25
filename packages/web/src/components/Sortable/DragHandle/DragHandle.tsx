import { Button } from 'antd';
import { definedOnly, required } from '@budget/core';
import { HolderOutlined } from '@ant-design/icons';
import { useDragHandle } from './useDragHandle.ts';

interface DragHandleProperties {
  readonly name: string;
  readonly disabled?: boolean;
}

export function DragHandle({ name, disabled }: DragHandleProperties) {
  const { id, attributes, listeners, setActivatorNodeRef, step } = useDragHandle();
  return (
    <Button
      {...definedOnly({ ref: setActivatorNodeRef, disabled })}
      type="text"
      size="small"
      icon={<HolderOutlined aria-hidden />}
      {...attributes}
      {...(disabled === true ? {} : listeners)}
      aria-label={`Move ${name}`}
      aria-roledescription="drag handle"
      title="Drag to move, or use the arrow keys"

      style={{ cursor: disabled === true ? undefined : 'grab', touchAction: 'none' }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
          return;
        }
        event.preventDefault();
        step(required(id), event.key === 'ArrowUp' ? -1 : 1);
      }}
    />
  );
}
