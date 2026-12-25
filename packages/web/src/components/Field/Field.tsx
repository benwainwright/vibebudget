import { type ReactNode, type CSSProperties, useId } from 'react';
import { Muted } from '../Muted/Muted.tsx';
import { Typography } from 'antd';

export interface FieldProperties {
  readonly label: ReactNode;
  readonly description?: ReactNode;
  readonly error?: ReactNode;
  readonly required?: boolean;
  readonly width?: number | string;
  readonly style?: CSSProperties;
}

interface FieldWithControl extends FieldProperties {
  readonly children: (id: string) => ReactNode;
}

export function Field({ label, description, error, required, width, style, children }: FieldWithControl) {
  const id = useId();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width, ...style }}>
      <label htmlFor={id} style={{ fontWeight: 500, fontSize: 14 }}>
        {label}
        {required && <span aria-hidden> *</span>}
      </label>
      {children(id)}
      {description && <Muted small>{description}</Muted>}
      {error && (
        <Typography.Text type="danger" style={{ fontSize: 12 }}>
          {error}
        </Typography.Text>
      )}
    </div>
  );
}
