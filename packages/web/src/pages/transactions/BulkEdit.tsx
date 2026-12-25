import {
  MAX_TAGS,
  TRANSFER_CATEGORY_ID,
  TRANSFER_PAYEE,
  type Account,
  type BulkResult,
  type Category,
  type CategoryGroup,
  type Transaction,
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

/** What happened, and why any were left as they were. */
function report(done: string, { changed, skipped }: BulkResult) {
  const reasons = [...new Set(skipped.map((skip) => skip.reason))];
  notifySuccess(
    `${done} ${plural(changed)}` + (skipped.length > 0 ? `; left ${String(skipped.length)} as they were: ${reasons.join(' ')}` : ''),
  );
}

/** Writes to many transactions, then refetches all they can change. */
function useBulk<TInput>(mutationFn: (input: TInput) => Promise<BulkResult>, done: string, onDone: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (result) => {
      report(done, result);
      onDone();
    },
    onError: notifyError,
    onSettled: () => {
      // As with changing one, what's spent from each category changes what its pot should hold.
      schedulePotSync(queryClient);
      return Promise.all([...IMPORTED_DATA, ['tags']].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}

interface Props {
  selected: Transaction[];
  groups: CategoryGroup[];
  categories: Category[];
  accounts: Account[];
  /** Every tag in use, to suggest. */
  knownTags: string[];
  onClear: () => void;
}

/** Changes the transactions chosen: only the fields filled in. */
function BulkEditForm({ selected, groups, categories, accounts, knownTags, onDone }: Omit<Props, 'onClear'> & { onDone: () => void }) {
  const [category, setCategory] = useState(KEEP);
  const [payee, setPayee] = useState('');
  const [addTags, setAddTags] = useState<string[]>([]);
  const [removeTags, setRemoveTags] = useState<string[]>([]);
  const save = useBulk(
    (json: Parameters<typeof client.transactions.bulk.$post>[0]['json']) => unwrap(client.transactions.bulk.$post({ json })),
    'Changed',
    onDone,
  );
  const theirTags = [...new Set(selected.flatMap((transaction) => transaction.tags))].sort();
  const toTransfer = fromChoice(category).categoryId === TRANSFER_CATEGORY_ID;
  const changes = {
    ...(category === KEEP ? {} : category === NONE ? { categoryId: null, transferAccountId: null } : fromChoice(category)),
    ...(payee.trim() && !toTransfer ? { payee: payee.trim() } : {}),
    ...(addTags.length > 0 ? { addTags } : {}),
    ...(removeTags.length > 0 ? { removeTags } : {}),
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
                ...categoryOptions(
                  groups,
                  categories,
                  accounts.filter((account) => !account.closed),
                ),
              ]}
            />
          )}
        </Field>
        <Field label="Payee">
          {(id) => (
            <Input
              id={id}
              placeholder="Leave as it is"
              value={toTransfer ? TRANSFER_PAYEE : payee}
              disabled={toTransfer}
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
              value={addTags}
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
                value={removeTags}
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

/** What can be done to the transactions ticked: edit them together, delete them, or untick them. */
export function BulkActions(props: Props) {
  const { selected, onClear } = props;
  const [editing, setEditing] = useState(false);
  const remove = useBulk((ids: string[]) => unwrap(client.transactions['bulk-delete'].$post({ json: { ids } })), 'Deleted', onClear);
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
            {...props}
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
