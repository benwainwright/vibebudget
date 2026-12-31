import type { TargetPanelProperties } from './TargetPanel.tsx';

type PanelInput = Pick<TargetPanelProperties, 'setOpened' | 'setShown' | 'save' | 'rule' | 'onSnooze' | 'onDelete' | 'onAskAgain'>;

export function useTargetPanel({ setOpened, setShown, save, rule, onSnooze, onDelete, onAskAgain }: PanelInput) {
  const close = () => {
    setOpened(false);
  };
  const handleClosed = () => {
    setShown(false);
  };
  const snooze = (isSnoozed: boolean) => {
    close();
    onSnooze(isSnoozed);
  };
  const askAgain = () => {
    close();
    onAskAgain();
  };
  const removeTarget = () => {
    close();
    onDelete();
  };
  return { close, closed: handleClosed, snooze, askAgain, remove: rule ? removeTarget : undefined, save, setOpened };
}
