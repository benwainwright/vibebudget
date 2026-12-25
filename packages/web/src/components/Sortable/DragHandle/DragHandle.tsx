import { useContext } from 'react';
import { HandleContext, ListContext } from '../contexts.ts';
import { Button } from 'antd';
import { definedOnly } from '@budget/core';
import { HolderOutlined } from '@ant-design/icons';

export function DragHandle({ name, disabled }: { name: string; disabled?: boolean }) {
  const { id, attributes, listeners, setActivatorNodeRef } = useContext(HandleContext);
  const { step } = useContext(ListContext)!;
  return (
    <Button
      {...definedOnly({ ref: setActivatorNodeRef, disabled })}
      type="text"
      size="small"
      icon={<HolderOutlined aria-hidden />}
      {...attributes}
      {...(disabled ? {} : listeners)}
      aria-label={`Move ${name}`}
      aria-roledescription="drag handle"
      title="Drag to move, or use the arrow keys"

      style={{ cursor: disabled ? undefined : 'grab', touchAction: 'none' }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        step(id!, event.key === 'ArrowUp' ? -1 : 1);
      }}
    />
  );
}
