import type { PayeeSummary } from '@budget/core';
import { MergeCellsOutlined, SearchOutlined } from '@ant-design/icons';
import { Alert, AutoComplete, Button, Checkbox, Flex, Input, Modal, Table, Tag, Typography } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../api.ts';
import { formatDate } from '../format.ts';
import { notifyError, notifySuccess } from '../notify.ts';
import { IMPORTED_DATA, usePayees } from '../queries.ts';
import { Field, Muted, PageHeader, rowTestId } from '../ui.tsx';

/** Gives the chosen payees one name, and adds rules so later transactions get it too. */
function MergeForm({ payees, onDone }: { payees: PayeeSummary[]; onDone: () => void }) {
  // The most used of them is the likeliest name to keep.
  const [name, setName] = useState((payees[0] as PayeeSummary).name);
  const [addRules, setAddRules] = useState(true);
  const queryClient = useQueryClient();
  const merge = useMutation({
    mutationFn: () => unwrap(client.payees.merge.$post({ json: { payees: payees.map((payee) => payee.name), name, addRules } })),
    onSuccess: ({ renamed, rules }) => {
      notifySuccess(
        `Renamed ${renamed} transaction${renamed === 1 ? '' : 's'} to ${name.trim()}` +
          (rules.length > 0 ? ` and added ${rules.length} rule${rules.length === 1 ? '' : 's'}` : ''),
      );
      onDone();
    },
    onError: notifyError,
    onSettled: () => Promise.all([...IMPORTED_DATA, ['rules']].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    merge.mutate();
  };

  return (
    <form onSubmit={submit} aria-label="Merge payees">
      <Flex vertical gap={16}>
        <Typography.Text>Merging {payees.map((payee) => payee.name).join(', ')}.</Typography.Text>
        <Field label="Name to keep" required>
          {(id) => (
            <AutoComplete
              id={id}
              options={payees.map((payee) => ({ value: payee.name }))}
              value={name}
              onChange={setName}
              // Suggests only the names like what's typed, so a new name leaves the button clear.
              showSearch={{ filterOption: true }}
              style={{ width: '100%' }}
            />
          )}
        </Field>
        <Checkbox checked={addRules} onChange={(event) => setAddRules(event.target.checked)}>
          Add rules so future transactions with these payees get this name
        </Checkbox>
        <Button type="primary" htmlType="submit" loading={merge.isPending} disabled={name.trim() === ''}>
          Merge
        </Button>
      </Flex>
    </form>
  );
}

export function PayeesPage() {
  const payees = usePayees();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [merging, setMerging] = useState(false);
  const all = payees.data ?? [];
  const shown = all.filter((payee) => payee.name.toLowerCase().includes(search.trim().toLowerCase()));
  const chosen = all.filter((payee) => selected.includes(payee.name));
  const toggle = (name: string, on: boolean) =>
    setSelected((current) => (on ? [...current, name] : current.filter((other) => other !== name)));

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Payees"
        extra={
          <Button type="primary" icon={<MergeCellsOutlined aria-hidden />} disabled={chosen.length < 2} onClick={() => setMerging(true)}>
            Merge {chosen.length > 1 ? `${chosen.length} payees` : 'payees'}
          </Button>
        }
      />
      <Muted>
        Choose payees that are really the same one and merge them. Their transactions get one name, and rules rename future ones as they
        arrive. You can change those rules on the Rules page.
      </Muted>
      {payees.error && <Alert type="error" title={payees.error.message} />}
      <Input
        placeholder="Search payees"
        aria-label="Search payees"
        prefix={<SearchOutlined aria-hidden />}
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
        allowClear
      />
      <Table<PayeeSummary>
        scroll={{ x: 'max-content' }}
        rowKey="name"
        dataSource={shown}
        loading={payees.isPending}
        pagination={{ pageSize: 100, hideOnSinglePage: true, showSizeChanger: false }}
        onRow={rowTestId((payee) => `payee-${payee.name}`)}
        locale={{ emptyText: payees.data ? (all.length === 0 ? 'No payees yet.' : 'No payees match.') : ' ' }}
        columns={[
          {
            key: 'choose',
            width: 48,
            render: (_, payee) => (
              <Checkbox
                aria-label={`Choose ${payee.name}`}
                checked={selected.includes(payee.name)}
                onChange={(event) => toggle(payee.name, event.target.checked)}
              />
            ),
          },
          {
            title: 'Payee',
            key: 'name',
            render: (_, payee) => (
              <Flex gap={8} align="center">
                <Typography.Text>{payee.name}</Typography.Text>
                {payee.renamedFrom > 0 && (
                  <Tag color="purple">
                    {payee.renamedFrom} rule{payee.renamedFrom === 1 ? '' : 's'} rename to this
                  </Tag>
                )}
              </Flex>
            ),
          },
          { title: 'Transactions', dataIndex: 'count', key: 'count', align: 'right' },
          { title: 'Last seen', key: 'lastDate', responsive: ['sm'], render: (_, payee) => formatDate(payee.lastDate) },
        ]}
      />

      <Modal open={merging} onCancel={() => setMerging(false)} title="Merge payees" footer={null} destroyOnHidden>
        {merging && (
          <MergeForm
            payees={chosen}
            onDone={() => {
              setMerging(false);
              setSelected([]);
            }}
          />
        )}
      </Modal>
    </Flex>
  );
}
