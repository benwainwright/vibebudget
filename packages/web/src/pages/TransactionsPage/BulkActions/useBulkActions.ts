import { useState } from 'react';
import { useBulk } from './useBulk.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';

interface UseBulkActionsInput {
  readonly onClear: () => void;
}

export function useBulkActions({ onClear }: UseBulkActionsInput) {
  const [editing, setEditing] = useState(false);
  const remove = useBulk({
    mutationFn: (ids: string[]) => unwrap(client.transactions['bulk-delete'].$post({ json: { ids } })),
    done: 'Deleted',
    onDone: onClear,
  });
  const openEditor = () => {
    setEditing(true);
  };
  const closeEditor = () => {
    setEditing(false);
  };
  return { editing, openEditor, closeEditor, remove };
}
