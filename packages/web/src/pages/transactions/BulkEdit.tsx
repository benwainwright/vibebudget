import {
  MAX_TAGS,
  TRANSFER_CATEGORY_ID,
  TRANSFER_PAYEE,
  type Account,
  type BulkResult,
  type Category,
  type CategoryGroup,
  type Transaction,
  inTextOrder,
} from '@budget/core';
import { DeleteOutlined, EditOutlined } from '@ant-design/icons';
import { Button, Flex, Input, Popconfirm, Select, Typography } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../../api.ts';
import { categoryOptions, fromChoice } from '../../components/CategorySelect.tsx';
import { tidyTags } from '../../components/EditTransactionForm.tsx';
import { SlideIn } from '../../components/SlideIn.tsx';
import { notifyError, notifySuccess } from '../../notify.ts';
import { IMPORTED_DATA, schedulePotSync } from '../../queries.ts';
import { Field } from '../../ui.tsx';

const KEEP = '__keep__';
const NONE = '__none__';

const plural = (count: number) => `${String(count)} transaction${count === 1 ? '' : 's'}`;

function report(done: string, { changed, skipped }: BulkResult) {
  const reasons = [...new Set(skipped.map((skip) => skip.reason))];
  notifySuccess(
    `${done} ${plural(changed)}` + (skipped.length > 0 ? `; left ${String(skipped.length)} as they were: ${reasons.join(' ')}` : ''),
  );
}

function useBulk<TInput>({
  mutationFn,
  done,
  onDone,
}: {
  mutationFn: (input: TInput) => Promise<BulkResult>;
  done: string;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (result) => {
      report(done, result);
      onDone();
    },
    onError: notifyError,
    onSettled: () => {
      schedulePotSync(queryClient);
      return Promise.all([...IMPORTED_DATA, ['tags']].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}

interface Properties {
  selected: Transaction[];
  groups: CategoryGroup[];
  categories: Category[];
  accounts: Account[];
  knownTags: string[];
  onClear: () => void;
}

function BulkEditForm({ selected, groups, categories, accounts, knownTags, onDone }: Omit<Properties, 'onClear'> & { onDone: () => void }) {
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

export function BulkActions(properties: Properties) {
  const { selected, onClear } = properties;
  const [editing, setEditing] = useState(false);
  const remove = useBulk({
    mutationFn: (ids: string[]) => unwrap(client.transactions['bulk-delete'].$post({ json: { ids } })),
    done: 'Deleted',
    onDone: onClear,
  });
  if (selected.length === 0) return null;
  const fromBank = selected.filter((transaction) => transaction.source === 'bank').length;
  return (
    <Flex gap={8} align="center" wrap className="bulk-actions" role="toolbar" aria-label="Chosen transactions">
      <Typography.Text strong>{plural(selected.length)} chosen</Typography.Text>
      <Button
        icon={<EditOutlined aria-hidden />}
        onClick={() => {
          setEditing(true);
        }}
      >
        Edit
      </Button>
      <Popconfirm
        title={`Delete ${plural(selected.length)}?`}
        description={
          fromBank > 0
            ? `${String(fromBank)} came from the bank and won’t be imported again, so balances will no longer match the bank’s.`
            : undefined
        }
        okText="Delete"
        okButtonProps={{ danger: true }}
        onConfirm={() => {
          remove.mutate(selected.map((transaction) => transaction.id));
        }}
      >
        <Button danger icon={<DeleteOutlined aria-hidden />} loading={remove.isPending}>
          Delete
        </Button>
      </Popconfirm>
      <Button type="text" onClick={onClear}>
        Choose none
      </Button>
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
    </Flex>
  );
}
