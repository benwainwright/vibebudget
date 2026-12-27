import { useState, type ReactNode } from 'react';

interface RememberedProperties<Value> {
  readonly start: Value;
  readonly onChange?: (next: Value) => void;
  readonly children: (value: Value, change: (next: Value) => void) => ReactNode;
}

export function Remembered<Value>({ start, onChange, children }: RememberedProperties<Value>) {
  const [value, setValue] = useState(start);
  const change = (next: Value) => {
    setValue(next);
    onChange?.(next);
  };
  return children(value, change);
}
