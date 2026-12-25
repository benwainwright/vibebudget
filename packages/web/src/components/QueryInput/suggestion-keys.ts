import type { KeyboardEvent } from 'react';

interface KeyActions {
  readonly isShowing: boolean;
  readonly isPicking: boolean;
  readonly onStep: (by: 1 | -1) => void;
  readonly onAccept: () => void;
  readonly onDismiss: () => void;
  readonly onSearch: () => void;
}

const showingActions = ({ onStep, onAccept }: KeyActions) =>
  new Map([
    [
      'ArrowDown',
      () => {
        onStep(1);
      },
    ],
    [
      'ArrowUp',
      () => {
        onStep(-1);
      },
    ],
    ['Tab', onAccept],
  ]);

export const suggestionKeys = (actions: KeyActions) => (event: KeyboardEvent<HTMLInputElement>) => {
  const { isShowing, isPicking, onDismiss, onSearch } = actions;
  if (event.key === 'Escape') {
    if (isShowing || isPicking) {
      event.stopPropagation();
    }
    onDismiss();
    return;
  }
  const shownAct = isShowing ? showingActions(actions).get(event.key) : undefined;
  const act = event.key === 'Enter' ? onSearch : shownAct;
  if (act === undefined) {
    return;
  }
  event.preventDefault();
  act();
};
