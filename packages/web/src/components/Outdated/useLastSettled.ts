import { useState } from 'react';

export function useLastSettled<Value extends string>(value: Value, isSettled: boolean): Value {
  const [settled, setSettled] = useState(value);
  if (isSettled && settled !== value) {
    setSettled(value);
  }
  return isSettled ? value : settled;
}
