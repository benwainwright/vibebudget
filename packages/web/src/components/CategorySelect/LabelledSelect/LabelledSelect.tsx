import type { ReactNode } from 'react';

interface LabelledSelectProperties {
  readonly id: string;
  readonly label: string;
  readonly children: ReactNode;
}

export function LabelledSelect({ id, label, children }: LabelledSelectProperties) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <label htmlFor={id} style={{ fontWeight: 500, fontSize: 14 }}>
        {label}
      </label>
      {children}
    </div>
  );
}
