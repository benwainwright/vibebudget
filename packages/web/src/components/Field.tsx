import { hasContent } from '#src/lib/has-content.ts';
import { type ReactNode, type CSSProperties, useId } from 'react';
import { Muted } from './Muted.tsx';
import { SavedNote } from './SavedNote/SavedNote.tsx';
import type { Saving } from './SavedNote/saving.ts';
import { Typography } from 'antd';

export interface FieldProperties {
  readonly label: ReactNode;
  readonly description?: ReactNode;
  readonly error?: ReactNode;
  readonly optional?: boolean;
  readonly width?: number | string;
  readonly style?: CSSProperties;
  readonly saving?: Saving;
}

interface FieldWithControl extends FieldProperties {
  readonly children: (id: string) => ReactNode;
}

export function Field({ label, description, error, optional = false, width, style, saving, children }: FieldWithControl) {
  const id = useId();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width, ...style }}>
      <div style={{ fontSize: 14 }}>
        <label htmlFor={id} style={{ fontWeight: 500 }}>
          {label}
        </label>
        {optional && ' (optional)'} {saving && <SavedNote saving={saving} />}
      </div>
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
