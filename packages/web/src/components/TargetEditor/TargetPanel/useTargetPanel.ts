import type { TargetPanelProperties } from './TargetPanel.tsx';

type PanelInput = Pick<TargetPanelProperties, 'setOpened' | 'setShown' | 'save' | 'rule' | 'onSnooze'>;

export function useTargetPanel({ setOpened, setShown, save, rule, onSnooze }: PanelInput) {
  const close = () => {
    setOpened(false);
  };
  const closed = () => {
    setShown(false);
  };
  const snooze = (isSnoozed: boolean) => {
    close();
    onSnooze(isSnoozed);
  };
  const removeTarget = () => {
    save(null);
  };
  return { close, closed, snooze, remove: rule ? removeTarget : undefined, save, setOpened };
}
