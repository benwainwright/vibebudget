import { Button } from 'antd';
import type { Pausable } from '#src/lib/pausable.ts';
import { NoticeButtons } from './NoticeButtons/NoticeButtons.tsx';

interface UndoButtonProperties {
  readonly timer: Pausable;
  readonly onUndo: () => void;
}

export function UndoButton({ timer, onUndo }: UndoButtonProperties) {
  return (
    <NoticeButtons timer={timer}>
      <Button size="small" onClick={onUndo}>
        Undo
      </Button>
    </NoticeButtons>
  );
}
