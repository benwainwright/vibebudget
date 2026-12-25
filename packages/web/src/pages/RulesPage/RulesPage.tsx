import { Grid, Switch, Flex, Button, Alert, Table, Typography } from 'antd';
import { useRules, useAccounts, useCategories } from '../../queries/use-queries.ts';
import { useState } from 'react';
import type { Rule } from '@budget/core';
import { useOptimistic } from '../../queries/useOptimistic.ts';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { updateList, inOrder } from '../../cache/lists.ts';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { applyRules } from './apply-rules.ts';
import { isUnsaved } from '../../cache/temporary-id.ts';
import { EditOutlined, PlayCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { DeleteButton } from '../../components/DeleteButton/DeleteButton.tsx';
import { PageHeader } from '../../components/PageHeader/PageHeader.tsx';
import { Muted } from '../../components/Muted/Muted.tsx';
import { SortableList } from '../../components/Sortable/SortableList/SortableList.tsx';
import { SortableRow } from '../../components/Sortable/SortableRow/SortableRow.tsx';
import { rowTestId } from '../../lib/row-test-id.ts';
import { DragHandle } from '../../components/Sortable/DragHandle/DragHandle.tsx';
import { QueryText } from '../../components/QueryText/QueryText.tsx';
import { statementOf } from '../../lib/rule-statements.ts';
import { SlideIn } from '../../components/SlideIn/SlideIn.tsx';
import { RuleForm } from '../../components/RuleForm/RuleForm.tsx';

export function RulesPage() {
  const isNarrow = Grid.useBreakpoint().sm === false;
  const rules = useRules();
  const accounts = useAccounts();
  const categories = useCategories();
  const [editing, setEditing] = useState<Rule | 'new' | null>(null);
  const toggle = useOptimistic({
    mutationFn: (input: { id: string; enabled: boolean }) =>
      unwrap(client.rules[':id'].$patch({ param: { id: input.id }, json: { enabled: input.enabled } })),
    affects: [['rules']],
    update: (queryClient, { id, enabled }) => {
      updateList<Rule>({
        queryClient,
        queryKey: ['rules'],
        change: (rules) => rules.map((rule) => (rule.id === id ? { ...rule, enabled } : rule)),
      });
    },
  });
  const remove = useOptimistic({
    mutationFn: (id: string) => unwrap(client.rules[':id'].$delete({ param: { id } })),
    affects: [['rules']],
    update: (queryClient, id) => {
      updateList<Rule>({ queryClient, queryKey: ['rules'], change: (rules) => rules.filter((rule) => rule.id !== id) });
    },
  });
  const reorder = useOptimistic({
    mutationFn: (ids: string[]) => unwrap(client.rules.order.$put({ json: { ids } })),
    affects: [['rules']],
    update: (queryClient, ids) => {
      updateList<Rule>({ queryClient, queryKey: ['rules'], change: (rules) => inOrder(rules, ids) });
    },
  });
  const queryClient = useQueryClient();
  const apply = useMutation({ mutationFn: () => applyRules({ queryClient }) });
  const list = rules.data ?? [];
  const ids = list.map((rule) => rule.id);
  const onSwitch = (rule: Rule) => (
    <Switch
      aria-label={`${rule.name} is on`}
      disabled={isUnsaved(rule.id)}
      checked={rule.enabled}
      onChange={(checked) => {
        toggle.mutate({ id: rule.id, enabled: checked });
      }}
    />
  );
  const actions = (rule: Rule) => (
    <Flex gap={4} justify="flex-end">
      <Button
        type="text"
        icon={<EditOutlined aria-hidden />}
        aria-label={`Edit ${rule.name}`}
        disabled={isUnsaved(rule.id)}
        onClick={() => {
          setEditing(rule);
        }}
      />
      <DeleteButton
        label={`Delete ${rule.name}`}
        warning={`Delete the rule ${rule.name}? Transactions it already categorised keep their category.`}
        disabled={isUnsaved(rule.id)}
        onConfirm={() => {
          remove.mutate(rule.id);
        }}
      />
    </Flex>
  );

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Rules"
        extra={
          <>
            <Button
              icon={<PlayCircleOutlined aria-hidden />}
              loading={apply.isPending}
              onClick={() => {
                apply.mutate();
              }}
              title="Renames payees, sets memos, and gives transactions the categories rules and schedules say, apart from any you chose or typed yourself"
            >
              Apply rules
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined aria-hidden />}
              onClick={() => {
                setEditing('new');
              }}
            >
              Add rule
            </Button>
          </>
        }
      />
      <Muted>
        New bank transactions are checked against each rule from the top down. The first rule that matches and renames the payee renames it.
        Then, going by the new name, the first that matches and sets a memo sets it, and the first that matches and sets a category sets it.
        Rules beat the category you last used for a payee. They never change a category you chose, or a memo you typed, yourself.
      </Muted>
      {rules.error && <Alert type="error" title={rules.error.message} />}

      <SortableList
        ids={ids}
        onReorder={(order) => {
          reorder.mutate(order);
        }}
      >
        <Table<Rule>
          components={{ body: { row: SortableRow } }}
          rowKey="id"
          dataSource={list}
          loading={rules.isPending}
          pagination={false}
          showHeader={!isNarrow}
          size={isNarrow ? 'small' : undefined}
          onRow={rowTestId((rule) => `rule-${rule.name}`)}
          locale={{ emptyText: rules.data ? 'No rules yet.' : ' ' }}
          columns={[
            {
              key: 'order',
              width: 40,
              render: (_item, rule) => <DragHandle name={rule.name} disabled={isUnsaved(rule.id)} />,
            },
            {
              title: 'Rule',
              key: 'rule',
              render: (_item, rule) => (
                <div style={{ overflowWrap: 'anywhere' }}>
                  <Typography.Text strong>{rule.name}</Typography.Text>
                  <div>
                    <QueryText
                      rule
                      query={statementOf({ rule, categories: categories.data?.categories ?? [], accounts: accounts.data ?? [] })}
                    />
                  </div>
                  {isNarrow && (
                    <Flex justify="space-between" align="center" style={{ marginTop: 6 }}>
                      {onSwitch(rule)}
                      {actions(rule)}
                    </Flex>
                  )}
                </div>
              ),
            },
            ...(isNarrow
              ? []
              : [
                  { title: 'On', key: 'on', render: (_item: unknown, rule: Rule) => onSwitch(rule) },
                  { key: 'actions', align: 'right' as const, render: (_item: unknown, rule: Rule) => actions(rule) },
                ]),
          ]}
        />
      </SortableList>

      <SlideIn
        open={editing !== null}
        onClose={() => {
          setEditing(null);
        }}
        title={editing === 'new' ? 'Add rule' : 'Edit rule'}
        width={560}
      >
        {editing !== null && (
          <RuleForm
            rule={editing === 'new' ? null : editing}
            onDone={() => {
              setEditing(null);
            }}
          />
        )}
      </SlideIn>
    </Flex>
  );
}
