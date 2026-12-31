import { hasContent } from '#src/lib/has-content.ts';
import { type ReactNode, type CSSProperties, useId } from 'react';
import { type FieldControl, buildFieldControl, getNoteId } from './field-control.ts';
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
  readonly children: (control: FieldControl) => ReactNode;
}

const listNotesOf = ({ error, optional, description }: Pick<FieldProperties, 'error' | 'optional' | 'description'>) => [
  ...(hasContent(error) ? (['error'] as const) : []),
  ...(optional === true ? (['optional'] as const) : []),
  ...(hasContent(description) ? (['description'] as const) : []),
];

export function Field({ label, description, error, optional = false, width, style, saving, children }: FieldWithControl) {
  const id = useId();
  const control = buildFieldControl(id, listNotesOf({ optional, description, error }));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width, ...style }}>
      <div style={{ fontSize: '0.875rem' }}>
        <label id={getNoteId(id, 'label')} htmlFor={id} style={{ fontWeight: 500 }}>
          {label}
        </label>
        {optional && <span id={getNoteId(id, 'optional')}> (optional)</span>}{' '}
        {saving && (
          <span style={{ display: 'inline-block', width: 0, whiteSpace: 'nowrap' }}>
            <SavedNote saving={saving} />
          </span>
        )}
      </div>
      {children(control)}
      {hasContent(description) && (
        <div id={getNoteId(id, 'description')}>
          <Muted small>{description}</Muted>
        </div>
      )}
      {hasContent(error) && (
        <Typography.Text id={getNoteId(id, 'error')} type="danger" style={{ fontSize: '0.75rem' }}>
          {error}
        </Typography.Text>
      )}
    </div>
  );
}
