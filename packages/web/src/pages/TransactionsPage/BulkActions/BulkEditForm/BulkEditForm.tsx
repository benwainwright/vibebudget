import { FormButtons } from '#src/components/FormButtons/FormButtons.tsx';
import { Flex, Typography } from 'antd';
import { plural } from '#src/pages/TransactionsPage/BulkActions/plural.ts';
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
  const { submit, isUnchanged, ...form } = useBulkEditForm({ selected, onDone });
  return (
    <form onSubmit={submit} aria-label="Edit transactions">
      <Flex vertical gap={16}>
        <Typography.Text type="secondary">Only what you fill in changes; the rest stays as each one has it.</Typography.Text>
        <BulkCategory {...form} context={context} />
        <BulkPayee {...form} />
        <TagsToAdd {...form} />
        <TagsToRemove {...form} />
        <FormButtons save={`Change ${plural(selected.length)}`} onCancel={onCancel} isDisabled={isUnchanged} />
      </Flex>
    </form>
  );
}
