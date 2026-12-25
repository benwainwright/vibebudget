import { HolderOutlined } from '@ant-design/icons';

interface DraggedProperties {
  readonly name: string | undefined;
}

export function Dragged({ name }: DraggedProperties) {
  return (
    <div className="drag-overlay">
      <HolderOutlined aria-hidden />
      {name}
    </div>
  );
}
