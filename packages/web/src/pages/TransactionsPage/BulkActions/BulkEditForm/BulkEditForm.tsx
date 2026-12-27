import { hasText } from '@budget/core';
import { FormButtons } from '#src/components/FormButtons/FormButtons.tsx';
import { Flex, Typography } from 'antd';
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
    <form onSubmit={submit} aria-label="Edit transactions">
      <Flex vertical gap={16}>
        <Typography.Text type="secondary">Only what you fill in changes; the rest stays as each one has it.</Typography.Text>
        <BulkCategory {...form} context={context} />
        <BulkPayee {...form} />
        <TagsToAdd {...form} />
        <TagsToRemove {...form} />
        {hasText(problem) && <Typography.Text type="danger">{problem}</Typography.Text>}
        <FormButtons save="Save" onCancel={onCancel} />
      </Flex>
    </form>
  );
}
