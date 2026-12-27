import type { TargetPanelProperties } from './TargetPanel.tsx';

type PanelInput = Pick<
  TargetPanelProperties,
  'setOpened' | 'setShown' | 'save' | 'rule' | 'onSnooze' | 'onAskAgain'
>;

export function useTargetPanel({
  setOpened,
  setShown,
  save,
  rule,
  onSnooze,
  onAskAgain,
}: PanelInput) {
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
  const askAgain = () => {
    close();
    onAskAgain();
  };
  const removeTarget = () => {
    save(null);
  };
  return {
    close,
    closed,
    snooze,
    askAgain,
    remove: rule ? removeTarget : undefined,
    save,
    setOpened,
  };
}
