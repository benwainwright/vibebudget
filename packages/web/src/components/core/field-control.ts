import { pickDefined } from '@budget/core';

export interface FieldControl {
  readonly id: string;
  readonly 'aria-describedby'?: string;
  readonly 'aria-invalid'?: true;
}

export type Note = 'error' | 'optional' | 'description';

export const getNoteId = (id: string, note: Note | 'label') => `${id}-${note}`;

export function buildFieldControl(id: string, notes: readonly Note[]): FieldControl {
  return {
    id,
    ...pickDefined({
      'aria-describedby': notes.length > 0 ? notes.map((note) => getNoteId(id, note)).join(' ') : undefined,
      'aria-invalid': notes.includes('error') ? (true as const) : undefined,
    }),
  };
}

export const buildNamedWithContent = (control: FieldControl) => ({
  ...control,
  'aria-labelledby': `${getNoteId(control.id, 'label')} ${control.id}`,
});
