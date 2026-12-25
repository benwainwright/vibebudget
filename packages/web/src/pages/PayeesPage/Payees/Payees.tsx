import { usePayees, useSimilarPayees } from '../../../queries/use-queries.ts';
import { useState } from 'react';
import { type PayeeSummary, inTextOrder, TRANSFER_PAYEE } from '@budget/core';
import { useDrawnRows } from '../../../components/MoreRows/useDrawnRows.ts';
import { Flex, Button, Typography, Alert, Input, Table, Checkbox, Tag } from 'antd';
import { PageHeader } from '../../../components/PageHeader/PageHeader.tsx';
import { SearchOutlined, MergeCellsOutlined } from '@ant-design/icons';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { Link } from 'react-router';
import { SimilarPayees } from '../SimilarPayees/SimilarPayees.tsx';
import { rowTestId } from '../../../lib/row-test-id.ts';
import { pressableRow } from '../../../lib/pressable-row.ts';
import { PayeeTags } from '../PayeeTags/PayeeTags.tsx';
import { formatDate } from '../../../lib/format.ts';
import { MoreRows } from '../../../components/MoreRows/MoreRows.tsx';
import { SlideIn } from '../../../components/SlideIn/SlideIn.tsx';
import { MergeForm } from '../MergeForm/MergeForm.tsx';

export function Payees({ linked }: { linked: string }) {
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
