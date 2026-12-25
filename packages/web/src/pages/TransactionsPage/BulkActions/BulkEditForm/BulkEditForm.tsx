import {
  type Transaction,
  type CategoryGroup,
  type Category,
  type Account,
  inTextOrder,
  TRANSFER_CATEGORY_ID,
  TRANSFER_PAYEE,
  MAX_TAGS,
} from '@budget/core';
import { useState, type FormEvent } from 'react';
import { useBulk } from '../useBulk.ts';
import { client } from '../../../../api/client.ts';
import { unwrap } from '../../../../api/unwrap.ts';
import { fromChoice, categoryOptions } from '../../../../components/CategorySelect/category-options.tsx';
import { Flex, Typography, Select, Input, Button } from 'antd';
import { Field } from '../../../../components/Field/Field.tsx';
import { tidyTags } from '../../../../components/EditTransactionForm/tidy-tags.ts';
import { plural } from '../plural.ts';

const KEEP = '__keep__';

const NONE = '__none__';

export interface Properties {
  selected: Transaction[];
  groups: CategoryGroup[];
  categories: Category[];
  accounts: Account[];
  knownTags: string[];
  onClear: () => void;
}

export function BulkEditForm({
  selected,
  groups,
  categories,
  accounts,
  knownTags,
  onDone,
}: Omit<Properties, 'onClear'> & { onDone: () => void }) {
  const [category, setCategory] = useState(KEEP);
  const [payee, setPayee] = useState('');
  const [tagsToAdd, setAddTags] = useState<string[]>([]);
  const [tagsToRemove, setRemoveTags] = useState<string[]>([]);
  const save = useBulk({
    mutationFn: (json: Parameters<typeof client.transactions.bulk.$post>[0]['json']) => unwrap(client.transactions.bulk.$post({ json })),
    done: 'Changed',
    onDone,
  });
  const theirTags = [...new Set(selected.flatMap((transaction) => transaction.tags))].toSorted(inTextOrder);
  const isToTransfer = fromChoice(category).categoryId === TRANSFER_CATEGORY_ID;
  const changes = {
    ...(category !== KEEP && (category === NONE ? { categoryId: null, transferAccountId: null } : fromChoice(category))),
    ...(payee.trim() && !isToTransfer && { payee: payee.trim() }),
    ...(tagsToAdd.length > 0 && { addTags: tagsToAdd }),
    ...(tagsToRemove.length > 0 && { removeTags: tagsToRemove }),
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ ids: selected.map((transaction) => transaction.id), ...changes });
  };

  return (
    <form onSubmit={submit} aria-label="Edit transactions">
      <Flex vertical gap={16}>
        <Typography.Text type="secondary">Only what you fill in changes; the rest stays as each one has it.</Typography.Text>
        <Field label="Category">
          {(id) => (
            <Select
              id={id}
              showSearch={{ optionFilterProp: 'label' }}
              value={category}
              onChange={setCategory}
              options={[
                {
                  label: 'Keep',
                  title: 'Keep',
                  options: [
                    { value: KEEP, label: 'Leave as it is' },
                    { value: NONE, label: 'Uncategorised' },
                  ],
                },
                ...categoryOptions({ groups, categories, transferAccounts: accounts.filter((account) => !account.closed) }),
              ]}
            />
          )}
        </Field>
        <Field label="Payee">
          {(id) => (
            <Input
              id={id}
              placeholder="Leave as it is"
              value={isToTransfer ? TRANSFER_PAYEE : payee}
              disabled={isToTransfer}
              onChange={(event) => {
                setPayee(event.currentTarget.value);
              }}
            />
          )}
        </Field>
        <Field label="Add tags">
          {(id) => (
            <Select
              id={id}
              mode="tags"
              tokenSeparators={[',']}
              options={knownTags.map((tag) => ({ value: tag, label: tag }))}
              value={tagsToAdd}
              onChange={(value: string[]) => {
                setAddTags(tidyTags(value));
              }}
              maxCount={MAX_TAGS}
            />
          )}
        </Field>
        {theirTags.length > 0 && (
          <Field label="Take off tags">
            {(id) => (
              <Select
                id={id}
                mode="multiple"
                options={theirTags.map((tag) => ({ value: tag, label: tag }))}
                value={tagsToRemove}
                onChange={setRemoveTags}
              />
            )}
          </Field>
        )}
        <Button type="primary" htmlType="submit" loading={save.isPending} disabled={Object.keys(changes).length === 0}>
          Change {plural(selected.length)}
        </Button>
      </Flex>
    </form>
  );
}
