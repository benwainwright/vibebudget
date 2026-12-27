import { useState } from 'react';

const APART_KEY = 'budget.transfers-apart';

export function useCollapseTransfers(): [boolean, (shouldCollapse: boolean) => void] {
  const [collapse, setCollapse] = useState(() => localStorage.getItem(APART_KEY) === null);
  return [
    collapse,
    (value) => {
      if (value) {
        localStorage.removeItem(APART_KEY);
      } else {
        localStorage.setItem(APART_KEY, 'true');
      }
      setCollapse(value);
    },
  ];
}
