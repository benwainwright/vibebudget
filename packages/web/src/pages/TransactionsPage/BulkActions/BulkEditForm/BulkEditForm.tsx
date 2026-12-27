import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { Typography } from 'antd';
import type { BulkProperties } from '#src/pages/TransactionsPage/BulkActions/types.ts';
import { BulkCategory } from './BulkCategory.tsx';
import { BulkPayee } from './BulkPayee.tsx';
import { TagsToAdd } from './TagsToAdd.tsx';
import { TagsToRemove } from './TagsToRemove.tsx';
import { useBulkEditForm } from './useBulkEditForm.ts';

export interface BulkEditFormProperties extends Omit<BulkProperties, 'onClear'> {
  readonly onDone: () => void;
  readonly onCancel: () => void;
}

export function BulkEditForm({ selected, context, onDone, onCancel }: BulkEditFormProperties) {
  const { submit, problem, ...form } = useBulkEditForm({ selected, onDone });
  return (
    <PanelForm
      onSubmit={submit}
      aria-label="Edit transactions"
      buttons={<FormButtons save="Save" entered={[form.category, form.payee, form.tagsToAdd, form.tagsToRemove]} onCancel={onCancel} />}
    >
      <Typography.Text type="secondary">Only what you fill in changes; the rest stays as each one has it.</Typography.Text>
      <BulkCategory {...form} context={context} error={problem} />
      <BulkPayee {...form} />
      <TagsToAdd {...form} />
      <TagsToRemove {...form} />
    </PanelForm>
  );
}
