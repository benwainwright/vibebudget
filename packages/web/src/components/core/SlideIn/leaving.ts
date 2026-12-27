import { createContext } from 'react';

export interface Leaving {
  readonly report: (isChanged: boolean) => void;
  readonly leave: (go: () => void) => void;
}

export const NOTHING_TO_LOSE: Leaving = {
  report: () => undefined,
  leave: (go) => {
    go();
  },
};

export const LeavingPanel = createContext(NOTHING_TO_LOSE);
