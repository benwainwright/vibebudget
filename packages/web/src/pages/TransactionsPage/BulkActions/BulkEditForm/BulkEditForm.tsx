import { TagsToRemove } from './TagsToRemove/TagsToRemove.tsx';
import { TagsToAdd } from './TagsToAdd/TagsToAdd.tsx';
import { BulkPayee } from './BulkPayee/BulkPayee.tsx';
import { BulkCategory } from './BulkCategory/BulkCategory.tsx';
import { type Transaction, type CategoryGroup, type Category, type Account } from '@budget/core';

import { Flex, Typography, Button } from 'antd';

import { plural } from '../plural.ts';
import { useBulkEditForm } from './useBulkEditForm.ts';

export const KEEP = '__keep__';

export const NONE = '__none__';

export interface Properties {
  selected: Transaction[];
  groups: CategoryGroup[];
  categories: Category[];
  accounts: Account[];
  knownTags: string[];
  onClear: () => void;
}

export interface BulkEditFormProperties extends Omit<Properties, 'onClear'> {
  readonly onDone: () => void;
}

export function BulkEditForm({ selected, groups, categories, accounts, knownTags, onDone }: Readonly<BulkEditFormProperties>) {
  const {
    category,
    setCategory,
    payee,
    setPayee,
    tagsToAdd,
    setAddTags,
    tagsToRemove,
    setRemoveTags,
    save,
    theirTags,
    isToTransfer,
    changes,
    submit,
  } = useBulkEditForm({ selected, onDone });

  return (
    <form onSubmit={submit} aria-label="Edit transactions">
      <Flex vertical gap={16}>
        <Typography.Text type="secondary">Only what you fill in changes; the rest stays as each one has it.</Typography.Text>
        <BulkCategory category={category} setCategory={setCategory} groups={groups} categories={categories} accounts={accounts} />
        <BulkPayee isToTransfer={isToTransfer} payee={payee} setPayee={setPayee} />
        <TagsToAdd tagsToAdd={tagsToAdd} setAddTags={setAddTags} knownTags={knownTags} />
        <TagsToRemove theirTags={theirTags} tagsToRemove={tagsToRemove} setRemoveTags={setRemoveTags} />
        <Button type="primary" htmlType="submit" loading={save.isPending} disabled={Object.keys(changes).length === 0}>
          Change {plural(selected.length)}
        </Button>
      </Flex>
    </form>
  );
}
