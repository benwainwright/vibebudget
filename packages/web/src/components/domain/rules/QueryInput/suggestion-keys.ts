import type { KeyboardEvent } from 'react';

interface KeyActions {
  readonly isShowing: boolean;
  readonly isPicking: boolean;
  readonly isChosen: boolean;
  readonly step: (by: 1 | -1) => void;
  readonly onAccept: () => void;
  readonly restart: () => void;
  readonly dismiss: () => void;
  readonly onSearch: () => void;
}

const buildShowingActions = ({ step }: KeyActions) =>
  new Map([
    [
      'ArrowDown',
      () => {
        step(1);
      },
    ],
    [
      'ArrowUp',
      () => {
        step(-1);
      },
    ],
  ]);

function actFor(key: string, actions: KeyActions) {
  if (key === 'Enter') {
    return actions.isChosen ? actions.onAccept : actions.onSearch;
  }
  if (actions.isShowing) {
    return buildShowingActions(actions).get(key);
  }
  return key === 'ArrowDown' && !actions.isPicking ? actions.restart : undefined;
}

export const createSuggestionKeys = (actions: KeyActions) => (event: KeyboardEvent<HTMLInputElement>) => {
  const { isShowing, isPicking, dismiss } = actions;
  if (event.key === 'Escape') {
    if (isShowing || isPicking) {
      event.stopPropagation();
    }
    dismiss();
    return;
  }
  const act = actFor(event.key, actions);
  if (act === undefined) {
    return;
  }
  event.preventDefault();
  act();
};
