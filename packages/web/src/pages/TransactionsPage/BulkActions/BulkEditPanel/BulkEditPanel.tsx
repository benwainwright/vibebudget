import type { Transaction } from '@budget/core';
import { type Properties, BulkEditForm } from '../BulkEditForm/BulkEditForm.tsx';
import { SlideIn } from '../../../../components/SlideIn/SlideIn.tsx';
import { plural } from '../plural.ts';
import type { useBulkActions } from '../useBulkActions.ts';

interface BulkEditPanelProperties extends Pick<ReturnType<typeof useBulkActions>, 'editing' | 'setEditing'> {
  readonly selected: Transaction[];
  readonly properties: Properties;
  readonly onClear: () => void;
}

export function BulkEditPanel({ editing, setEditing, selected, properties, onClear }: Readonly<BulkEditPanelProperties>) {
  return (
    <SlideIn
      open={editing}
      onClose={() => {
        setEditing(false);
      }}
      title={`Edit ${plural(selected.length)}`}
    >
      {editing && (
        <BulkEditForm
          {...properties}
          onDone={() => {
            setEditing(false);
            onClear();
          }}
        />
      )}
    </SlideIn>
  );
}
