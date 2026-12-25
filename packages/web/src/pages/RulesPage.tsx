import { parseRuleStatement, ruleSchema, type Rule } from '@budget/core';
import { EditOutlined, PlayCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Grid, Switch, Table, Typography } from 'antd';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../api.ts';
import { inOrder, isUnsaved, tempId, updateList } from '../cache.ts';
import { fromChoice } from '../components/CategorySelect.tsx';
import { DeleteButton } from '../components/DeleteButton.tsx';
import { QueryEditor } from '../components/QueryEditor.tsx';
import { QueryText } from '../components/QueryInput.tsx';
import { SlideIn } from '../components/SlideIn.tsx';
import { firstProblem } from '../forms.ts';
import { DragHandle, SortableList, SortableRow } from '../components/Sortable.tsx';
import { readStatement, statementOf } from '../ruleStatements.ts';
import { notifyError, notifySuccess } from '../notify.ts';
import { IMPORTED_DATA, schedulePotSync, useAccounts, useCategories, useOptimistic, useRules } from '../queries.ts';
import { Muted, PageHeader, rowTestId, SwitchField, TextField } from '../ui.tsx';

interface RuleFields {
  name: string;
  query: string;
  categoryId: string | null;
  transferAccountId: string | null;
  payee: string | null;
  memo: string | null;
  enabled: boolean;
}

/** What a new rule starts with, e.g. when made from a transaction. */
export interface RuleStart {
  name: string;
  query: string;
  /** A category, or a transfer's `transfer:<account>` as the category picker has it. */
  categoryId: string | null;
  /** The name to rename matching payees to. */
  payee?: string;
}

/**
 * Runs every rule over saved transactions, and says what changed. With
 * `recategorise`, the rule `ruleId` also changes the category of what it matches.
 */
async function applyRules(queryClient: QueryClient, recategorise = false, ruleId = '') {
  try {
    const { categorised, linked, renamed, memos } = await unwrap(client.rules.apply.$post());
    const { recategorised } = recategorise
      ? await unwrap(client.rules[':id'].recategorise.$post({ param: { id: ruleId } }))
      : { recategorised: 0 };
    notifySuccess(
      `Categorised ${String(categorised)} transaction${categorised === 1 ? '' : 's'}` +
        (recategorised > 0 ? `, changed the category of ${String(recategorised)}` : '') +
        (renamed > 0 ? `, renamed ${String(renamed)}` : '') +
        (memos > 0 ? `, set the memo of ${String(memos)}` : '') +
        (linked > 0 ? ` and linked ${String(linked)} to recurring transactions` : ''),
    );
  } catch (error) {
    notifyError(error as Error);
  } finally {
    // New categories change what each pot should hold.
    schedulePotSync(queryClient);
    await Promise.all(IMPORTED_DATA.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  }
}

/** Whether a rule as written gives what it matches a category, or makes it a transfer. */
function setsCategory(statement: string): boolean {
  const parsed = parseRuleStatement(statement);
  return parsed.ok && (parsed.statement.set.category !== undefined || parsed.statement.set.transfer !== undefined);
}

/** Adds or edits a rule. `initial` fills in a new one. */
export function RuleForm({ rule, initial, onDone }: { rule: Rule | null; initial?: RuleStart; onDone: () => void }) {
  const accounts = useAccounts();
  const categories = useCategories();
  const [name, setName] = useState(rule?.name ?? initial?.name ?? '');
  const categoryList = categories.data?.categories ?? [];
  const accountList = accounts.data ?? [];
  // A rule is written `set … where …`; a new one starts with what it would set.
  const action = rule ?? (initial && { query: initial.query, payee: initial.payee ?? null, memo: null, ...fromChoice(initial.categoryId) });
  const [statement, setStatement] = useState(() => (action ? statementOf(action, categoryList, accountList) : ''));
  const [enabled, setEnabled] = useState(rule?.enabled ?? true);
  const [overwrite, setOverwrite] = useState(false);
  const queryClient = useQueryClient();
  const save = useOptimistic({
    mutationFn: async ({ apply, overwrite, ...input }: RuleFields & { apply: boolean; overwrite: boolean }) => {
      const saved = rule
        ? await unwrap(client.rules[':id'].$patch({ param: { id: rule.id }, json: input }))
        : await unwrap(client.rules.$post({ json: input }));
      // Once it's saved, so it's one of the rules applied.
      if (apply) await applyRules(queryClient, overwrite, saved.id);
      return saved;
    },
    affects: [['rules']],
    update: (queryClient, { apply: _, overwrite: __, ...input }) => {
      updateList<Rule>(queryClient, ['rules'], (rules) =>
        rule
          ? rules.map((existing) => (existing.id === rule.id ? { ...existing, ...input } : existing))
          : [...rules, { id: tempId(), sortOrder: Number.MAX_SAFE_INTEGER, ...input }],
      );
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // "Save and apply" runs the rules over uncategorised transactions straight after.
    const apply = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'apply';
    const read = readStatement(statement, categoryList, accountList, action);
    const input = {
      name,
      ...(read.ok ? read.rule : { query: '', categoryId: null, transferAccountId: null, payee: null, memo: null }),
      enabled,
    };
    // A missing name first, as it comes first in the form.
    const problem = read.ok || name.trim() === '' ? firstProblem(ruleSchema.safeParse(input)) : read.message;
    if (problem) {
      notifyError(new Error(problem));
      return;
    }
    save.mutate({ ...input, apply, overwrite });
    onDone();
  };

  return (
    <form onSubmit={submit} aria-label="Rule">
      <Flex vertical gap={16}>
        <TextField label="Name" value={name} onChange={setName} />
        <QueryEditor value={statement} onChange={setStatement} rule />
        <SwitchField label="Rule is on" checked={enabled} onChange={setEnabled} />
        {setsCategory(statement) && (
          <SwitchField
            label="Apply to transactions that already have a category"
            description="With “Save and apply”, everything this rule matches gets its category, even where a schedule or an earlier rule gave another, apart from splits, transfers and categories you chose yourself."
            checked={overwrite}
            onChange={setOverwrite}
          />
        )}
        <Flex gap={8} wrap>
          <Button type="primary" htmlType="submit">
            Save rule
          </Button>
          <Button htmlType="submit" value="apply" icon={<PlayCircleOutlined aria-hidden />}>
            Save and apply
          </Button>
        </Flex>
      </Flex>
    </form>
  );
}

export function RulesPage() {
  // On a phone the switch and buttons go under each rule, so its text has the width.
  const narrow = Grid.useBreakpoint().sm === false;
  const rules = useRules();
  const accounts = useAccounts();
  const categories = useCategories();
  const [editing, setEditing] = useState<Rule | 'new' | null>(null);
  const toggle = useOptimistic({
    mutationFn: (input: { id: string; enabled: boolean }) =>
      unwrap(client.rules[':id'].$patch({ param: { id: input.id }, json: { enabled: input.enabled } })),
    affects: [['rules']],
    update: (queryClient, { id, enabled }) => {
      updateList<Rule>(queryClient, ['rules'], (rules) => rules.map((rule) => (rule.id === id ? { ...rule, enabled } : rule)));
    },
  });
  const remove = useOptimistic({
    mutationFn: (id: string) => unwrap(client.rules[':id'].$delete({ param: { id } })),
    affects: [['rules']],
    update: (queryClient, id) => {
      updateList<Rule>(queryClient, ['rules'], (rules) => rules.filter((rule) => rule.id !== id));
    },
  });
  const reorder = useOptimistic({
    mutationFn: (ids: string[]) => unwrap(client.rules.order.$put({ json: { ids } })),
    affects: [['rules']],
    update: (queryClient, ids) => {
      updateList<Rule>(queryClient, ['rules'], (rules) => inOrder(rules, ids));
    },
  });
  // The server works out what changes, so this one waits for its answer.
  const queryClient = useQueryClient();
  const apply = useMutation({ mutationFn: () => applyRules(queryClient) });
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
          showHeader={!narrow}
          size={narrow ? 'small' : undefined}
          onRow={rowTestId((rule) => `rule-${rule.name}`)}
          locale={{ emptyText: rules.data ? 'No rules yet.' : ' ' }}
          columns={[
            {
              key: 'order',
              width: 40,
              render: (_, rule) => <DragHandle name={rule.name} disabled={isUnsaved(rule.id)} />,
            },
            {
              title: 'Rule',
              key: 'rule',
              render: (_, rule) => (
                <div style={{ overflowWrap: 'anywhere' }}>
                  <Typography.Text strong>{rule.name}</Typography.Text>
                  <div>
                    <QueryText rule query={statementOf(rule, categories.data?.categories ?? [], accounts.data ?? [])} />
                  </div>
                  {narrow && (
                    <Flex justify="space-between" align="center" style={{ marginTop: 6 }}>
                      {onSwitch(rule)}
                      {actions(rule)}
                    </Flex>
                  )}
                </div>
              ),
            },
            ...(narrow
              ? []
              : [
                  { title: 'On', key: 'on', render: (_: unknown, rule: Rule) => onSwitch(rule) },
                  { key: 'actions', align: 'right' as const, render: (_: unknown, rule: Rule) => actions(rule) },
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
