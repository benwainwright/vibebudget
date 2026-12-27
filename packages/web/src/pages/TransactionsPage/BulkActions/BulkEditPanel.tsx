import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { BulkEditForm } from './BulkEditForm/BulkEditForm.tsx';
import { plural } from './plural.ts';
import type { BulkProperties } from './types.ts';

interface BulkEditPanelProperties extends Pick<BulkProperties, 'selected' | 'context'> {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onDone: () => void;
}

export function BulkEditPanel({
  open,
  selected,
  context,
  onClose,
  onDone,
}: BulkEditPanelProperties) {
  return (
    <SlideIn open={open} onClose={onClose} title={`Edit ${plural(selected.length)}`}>
      {open && (
        <BulkEditForm selected={selected} context={context} onDone={onDone} onCancel={onClose} />
      )}
    </SlideIn>
  );
}
