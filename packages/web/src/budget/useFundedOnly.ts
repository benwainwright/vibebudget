import { useState } from 'react';

const FUNDED_ONLY_KEY = 'budget.funded-only';

export function useFundedOnly(): [boolean, (isFundedOnly: boolean) => void] {
  const [isFundedOnly, setIsFundedOnly] = useState(() => localStorage.getItem(FUNDED_ONLY_KEY) !== null);
  return [
    isFundedOnly,
    (value) => {
      if (value) {
        localStorage.setItem(FUNDED_ONLY_KEY, 'true');
      } else {
        localStorage.removeItem(FUNDED_ONLY_KEY);
      }
      setIsFundedOnly(value);
    },
  ];
}
