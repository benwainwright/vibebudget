import { hasContent } from '#src/lib/has-content.ts';
import { type ReactNode, type CSSProperties, useId } from 'react';
import { Muted } from './Muted.tsx';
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
        {required === true && <span aria-hidden> *</span>}
      </label>
      {children(id)}
      {hasContent(description) && <Muted small>{description}</Muted>}
      {hasContent(error) && (
        <Typography.Text type="danger" style={{ fontSize: 12 }}>
          {error}
        </Typography.Text>
      )}
    </div>
  );
}
