import { Button } from 'antd';

interface UndoButtonProperties {
  readonly onUndo: () => void;
}

export function UndoButton({ onUndo }: UndoButtonProperties) {
  return (
    <Button size="small" onClick={onUndo}>
      Undo
    </Button>
  );
}
