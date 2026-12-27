import { definedOnly } from '@budget/core';

export interface FieldControl {
  readonly id: string;
  readonly 'aria-describedby'?: string;
  readonly 'aria-invalid'?: true;
}

export type Note = 'error' | 'optional' | 'description';

export const noteId = (id: string, note: Note | 'label') => `${id}-${note}`;

export function fieldControl(id: string, notes: readonly Note[]): FieldControl {
  return {
    id,
    ...definedOnly({
      'aria-describedby':
        notes.length > 0 ? notes.map((note) => noteId(id, note)).join(' ') : undefined,
      'aria-invalid': notes.includes('error') ? (true as const) : undefined,
    }),
  };
}

export const namedWithContent = (control: FieldControl) => ({
  ...control,
  'aria-labelledby': `${noteId(control.id, 'label')} ${control.id}`,
});
