import { MAX_TAGS, TRANSFER_PAYEE, type PayeeSummary, inTextOrder } from '@budget/core';
import { CloseOutlined, MergeCellsOutlined, SearchOutlined } from '@ant-design/icons';
import { Alert, AutoComplete, Button, Card, Checkbox, Flex, Input, Select, Table, Tag, Typography } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { client, unwrap } from '../api.ts';
import { formatDate } from '../format.ts';
import { notifyError, notifySuccess } from '../notify.ts';
import { updateList } from '../cache.ts';
import { tidyTags } from '../components/EditTransactionForm.tsx';
import { MoreRows, useDrawnRows } from '../components/MoreRows.tsx';
import { SlideIn } from '../components/SlideIn.tsx';
import { IMPORTED_DATA, useOptimistic, usePayees, useSimilarPayees } from '../queries.ts';
import { Field, Muted, PageHeader, pressableRow, rowTestId } from '../ui.tsx';

function MergeForm({ payees, onDone }: { payees: PayeeSummary[]; onDone: () => void }) {
  const [name, setName] = useState((payees[0] as PayeeSummary).name);
  const [shouldAddRules, setAddRules] = useState(true);
  const queryClient = useQueryClient();
  const merge = useMutation({
    mutationFn: () =>
      unwrap(client.payees.merge.$post({ json: { payees: payees.map((payee) => payee.name), name, addRules: shouldAddRules } })),
    onSuccess: ({ renamed, rules }) => {
      notifySuccess(
        `Renamed ${String(renamed)} transaction${renamed === 1 ? '' : 's'} to ${name.trim()}` +
          (rules.length > 0 ? ' and added a rule' : ''),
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
              showSearch={{ filterOption: true }}
              style={{ width: '100%' }}
            />
          )}
        </Field>
        <Checkbox
          checked={shouldAddRules}
          onChange={(event) => {
            setAddRules(event.target.checked);
          }}
        >
          Add a rule so future transactions with these payees get this name
        </Checkbox>
        <Button type="primary" htmlType="submit" loading={merge.isPending} disabled={name.trim() === ''}>
          Merge
        </Button>
      </Flex>
    </form>
  );
}

const SUGGESTIONS_AT_ONCE = 5;

function SimilarPayees({ groups, onMerge }: { groups: PayeeSummary[][]; onMerge: (payees: PayeeSummary[]) => void }) {
  const [all, setAll] = useState(false);
  const notSame = useOptimistic({
    mutationFn: ({ group, leaveOut }: { group: PayeeSummary[]; leaveOut?: string }) => {
      const names = group.map((payee) => payee.name);
      return unwrap(
        client.payees['not-same'].$post({
          json: leaveOut ? { payee: leaveOut, others: names.filter((name) => name !== leaveOut) } : { payees: names },
        }),
      );
    },
    affects: [['payees', 'similar']],
    update: (queryClient, { group, leaveOut }) => {
      updateList<PayeeSummary[]>({
        queryClient,
        queryKey: ['payees', 'similar'],
        change: (list) =>
          list
            .map((other) =>
              other[0]?.name === group[0]?.name ? (leaveOut ? other.filter((payee) => payee.name !== leaveOut) : []) : other,
            )
            .filter((other) => other.length > 1),
      });
    },
  });
  return (
    <Card size="small" title={`${String(groups.length)} payee${groups.length === 1 ? '' : 's'} may have more than one name`}>
      <Flex vertical gap={8} role="list" aria-label="Payees to merge">
        <Muted small>Some names not the same as the rest? Leave them out with their ✕, then merge the others.</Muted>
        {(all ? groups : groups.slice(0, SUGGESTIONS_AT_ONCE)).map((group) => (
          <Flex key={group.map((payee) => payee.name).join('\n')} gap={8} align="center" wrap role="listitem" aria-label={group[0]?.name}>
            <Flex gap={4} wrap style={{ flex: 1, minWidth: 200 }}>
              {group.map((payee) => (
                <Tag
                  key={payee.name}
                  closable
                  closeIcon={<CloseOutlined aria-label={`Leave ${payee.name} out`} />}
                  onClose={(event) => {
                    event.preventDefault();
                    notSame.mutate({ group, leaveOut: payee.name });
                  }}
                >
                  {payee.name} <Muted small>({payee.count})</Muted>
                </Tag>
              ))}
            </Flex>
            <Button
              size="small"
              type="primary"
              icon={<MergeCellsOutlined aria-hidden />}
              onClick={() => {
                onMerge(group);
              }}
            >
              Merge
            </Button>
            <Button
              size="small"
              icon={<CloseOutlined aria-hidden />}
              onClick={() => {
                notSame.mutate({ group });
              }}
            >
              Not the same
            </Button>
          </Flex>
        ))}
        {!all && groups.length > SUGGESTIONS_AT_ONCE && (
          <Button
            type="link"
            style={{ alignSelf: 'flex-start', padding: 0 }}
            onClick={() => {
              setAll(true);
            }}
          >
            Show all {groups.length}
          </Button>
        )}
      </Flex>
    </Card>
  );
}

function PayeeTags({ payee, known, autoFocus }: { payee: PayeeSummary; known: string[]; autoFocus: boolean }) {
  const save = useOptimistic({
    mutationFn: (tags: string[]) => unwrap(client.payees.tags.$put({ json: { payee: payee.name, tags } })),
    affects: [['payees'], ['transactions']],
    update: (queryClient, tags) => {
      updateList<PayeeSummary>({
        queryClient,
        queryKey: ['payees'],
        change: (list) => list.map((other) => (other.name === payee.name ? { ...other, tags } : other)),
      });
    },
  });
  return (
    <Select
      aria-label={`Tags for ${payee.name}`}
      mode="tags"
      autoFocus={autoFocus}
      size="small"
      variant="borderless"
      tokenSeparators={[',']}
      placeholder="Add tags"
      options={known.map((tag) => ({ value: tag, label: tag }))}
      value={payee.tags}
      onChange={(value: string[]) => {
        save.mutate(tidyTags(value));
      }}
      maxCount={MAX_TAGS}
      style={{ minWidth: 160 }}
    />
  );
}

export function PayeesPage() {
  const [parameters] = useSearchParams();
  const linked = parameters.get('payee') ?? '';
  return <Payees key={linked} linked={linked} />;
}

function Payees({ linked }: { linked: string }) {
  const payees = usePayees();
  const [search, setSearch] = useState(linked);
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [merging, setMerging] = useState<PayeeSummary[] | null>(null);
  const [checking, setChecking] = useState(false);
  const similar = useSimilarPayees(checking);
  const all = payees.data ?? [];
  const knownTags = [...new Set(all.flatMap((payee) => payee.tags))].toSorted(inTextOrder);
  const typed = search.trim().toLowerCase();
  const matching = all.filter((payee) => payee.name.toLowerCase().includes(typed) || payee.tags.some((tag) => tag.includes(typed)));
  const isLinked = (payee: PayeeSummary) => payee.name === linked;
  const shown = [...matching.filter((payee) => isLinked(payee)), ...matching.filter((payee) => !isLinked(payee))];
  const { drawn, showMore } = useDrawnRows(search);
  const chosen = all.filter((payee) => selected.includes(payee.name));
  const toggle = (name: string, isOn: boolean) => {
    setSelected((current) => (isOn ? [...current, name] : current.filter((other) => other !== name)));
  };

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Payees"
        extra={
          <>
            <Button
              icon={<SearchOutlined aria-hidden />}
              loading={similar.isFetching}
              onClick={() => {
                checking ? void similar.refetch() : setChecking(true);
              }}
            >
              Check for duplicates
            </Button>
            <Button
              type="primary"
              icon={<MergeCellsOutlined aria-hidden />}
              disabled={chosen.length < 2}
              onClick={() => {
                setMerging(chosen);
              }}
            >
              Merge {chosen.length > 1 ? `${String(chosen.length)} payees` : 'payees'}
            </Button>
          </>
        }
      />
      <Muted>
        Choose payees that are really the same one and merge them. Their transactions get one name, and rules rename future ones as they
        arrive. You can change those rules in <Link to="/settings/rules">Rules</Link>. Tag payees to find or categorise all of a kind, as in{' '}
        <Typography.Text code>set category = Social where payee.tag = bar</Typography.Text>.
      </Muted>
      {payees.error && <Alert type="error" title={payees.error.message} />}
      {checking && similar.error && <Alert type="error" title={similar.error.message} />}
      {checking && similar.data && similar.data.length > 0 && <SimilarPayees groups={similar.data} onMerge={setMerging} />}
      {checking && similar.data?.length === 0 && !similar.isFetching && !similar.error && (
        <Alert type="success" title="No duplicates found." />
      )}
      <Input
        placeholder="Search payees by name or tag"
        aria-label="Search payees"
        prefix={<SearchOutlined aria-hidden />}
        value={search}
        onChange={(event) => {
          setSearched(true);
          setSearch(event.currentTarget.value);
        }}
        allowClear
      />
      <Table<PayeeSummary>
        scroll={{ x: 'max-content' }}
        rowKey="name"
        dataSource={shown.slice(0, drawn)}
        loading={payees.isPending}
        pagination={false}
        onRow={(payee) => ({
          ...rowTestId<PayeeSummary>(({ name }) => `payee-${name}`)(payee),
          ...(payee.name !== TRANSFER_PAYEE &&
            pressableRow(() => {
              toggle(payee.name, !selected.includes(payee.name));
            })),
        })}
        locale={{ emptyText: payees.data ? (all.length === 0 ? 'No payees yet.' : 'No payees match.') : ' ' }}
        columns={[
          {
            key: 'choose',
            width: 48,
            render: (_item, payee) =>
              payee.name !== TRANSFER_PAYEE && (
                <Checkbox
                  aria-label={`Choose ${payee.name}`}
                  checked={selected.includes(payee.name)}
                  onChange={(event) => {
                    toggle(payee.name, event.target.checked);
                  }}
                />
              ),
          },
          {
            title: 'Payee',
            key: 'name',
            render: (_item, payee) => (
              <Flex gap={8} align="center">
                <Typography.Text>{payee.name}</Typography.Text>
                {payee.renamedFrom > 0 && (
                  <Tag color="purple">
                    {payee.renamedFrom === 1 ? 'A rule renames' : `${String(payee.renamedFrom)} rules rename`} to this
                  </Tag>
                )}
              </Flex>
            ),
          },
          {
            title: 'Tags',
            key: 'tags',
            render: (_item, payee) => <PayeeTags payee={payee} known={knownTags} autoFocus={isLinked(payee) && !searched} />,
          },
          { title: 'Transactions', dataIndex: 'count', key: 'count', align: 'right' },
          { title: 'Last seen', key: 'lastDate', responsive: ['sm'], render: (_item, payee) => formatDate(payee.lastDate) },
        ]}
      />

      <MoreRows more={drawn < shown.length} onMore={showMore} />

      <SlideIn
        open={merging !== null}
        onClose={() => {
          setMerging(null);
        }}
        title="Merge payees"
      >
        {merging && (
          <MergeForm
            payees={merging}
            onDone={() => {
              setMerging(null);
              setSelected([]);
            }}
          />
        )}
      </SlideIn>
    </Flex>
  );
}
