import { ruleSchema, type Condition, type Rule } from '@budget/core';
import { EditOutlined, PlayCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Modal, Switch, Table, Tag, Typography } from 'antd';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../api.ts';
import { inOrder, isUnsaved, tempId, updateList } from '../cache.ts';
import { CategorySelect, fromChoice, toChoice } from '../components/CategorySelect.tsx';
import { DeleteButton } from '../components/DeleteButton.tsx';
import { ConditionsEditor } from '../components/ConditionsEditor.tsx';
import { MatchPreview } from '../components/MatchPreview.tsx';
import { blankCondition, categoryName, describeConditions, firstProblem, moved } from '../conditions.ts';
import { notifyError, notifySuccess } from '../notify.ts';
import { IMPORTED_DATA, useAccounts, useCategories, useOptimistic, useRules } from '../queries.ts';
import { PayeeField } from '../components/PayeeField.tsx';
import { Muted, MoveButtons, PageHeader, rowTestId, SwitchField, TextField } from '../ui.tsx';

interface RuleFields {
  name: string;
  conditions: Condition[];
  categoryId: string | null;
  transferAccountId: string | null;
  payee: string | null;
  enabled: boolean;
}

/** What a new rule starts with, e.g. when made from a transaction. */
export interface RuleStart {
  name: string;
  conditions: Condition[];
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
    const { categorised, linked, renamed } = await unwrap(client.rules.apply.$post());
    const { recategorised } = recategorise
      ? await unwrap(client.rules[':id'].recategorise.$post({ param: { id: ruleId } }))
      : { recategorised: 0 };
    notifySuccess(
      `Categorised ${categorised} transaction${categorised === 1 ? '' : 's'}` +
        (recategorised > 0 ? `, changed the category of ${recategorised}` : '') +
        (renamed > 0 ? `, renamed ${renamed}` : '') +
        (linked > 0 ? ` and linked ${linked} to recurring transactions` : ''),
    );
  } catch (error) {
    notifyError(error as Error);
  } finally {
    await Promise.all(IMPORTED_DATA.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  }
}

/** Adds or edits a rule. `initial` fills in a new one. */
export function RuleForm({ rule, initial, onDone }: { rule: Rule | null; initial?: RuleStart; onDone: () => void }) {
  const accounts = useAccounts();
  const categories = useCategories();
  const start = rule ?? initial;
  const [name, setName] = useState(start?.name ?? '');
  const [conditions, setConditions] = useState<Condition[]>(start?.conditions ?? [blankCondition('text')]);
  const [choice, setChoice] = useState<string | null>(
    rule ? toChoice(rule.categoryId, rule.transferAccountId) : (initial?.categoryId ?? null),
  );
  const [payee, setPayee] = useState(rule?.payee ?? initial?.payee ?? '');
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
    update: (queryClient, { apply: _, overwrite: __, ...input }) =>
      updateList<Rule>(queryClient, ['rules'], (rules) =>
        rule
          ? rules.map((existing) => (existing.id === rule.id ? { ...existing, ...input } : existing))
          : [...rules, { id: tempId(), sortOrder: Number.MAX_SAFE_INTEGER, ...input }],
      ),
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // "Save and apply" runs the rules over uncategorised transactions straight after.
    const apply = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'apply';
    const { categoryId, transferAccountId } = fromChoice(choice);
    const input = { name, conditions, categoryId, transferAccountId, payee: payee.trim() || null, enabled };
    const problem = firstProblem(ruleSchema.safeParse(input));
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
        <ConditionsEditor value={conditions} accounts={accounts.data ?? []} onChange={setConditions} />
        <MatchPreview conditions={conditions} />
        <PayeeField label="Change payee to" description="Leave blank to keep the bank’s name" value={payee} onChange={setPayee} />
        <CategorySelect
          label="Set category to"
          hideLabel={false}
          value={choice}
          groups={categories.data?.groups ?? []}
          categories={categories.data?.categories ?? []}
          transferAccounts={(accounts.data ?? []).filter((account) => !account.closed)}
          onChange={setChoice}
        />
        <SwitchField label="Rule is on" checked={enabled} onChange={setEnabled} />
        {choice !== null && (
          <SwitchField
            label="Apply to transactions that already have a category"
            description="With “Save and apply”, everything this rule matches gets its category, apart from splits and transfers."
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
  const rules = useRules();
  const accounts = useAccounts();
  const categories = useCategories();
  const [editing, setEditing] = useState<Rule | 'new' | null>(null);
  const toggle = useOptimistic({
    mutationFn: (input: { id: string; enabled: boolean }) =>
      unwrap(client.rules[':id'].$patch({ param: { id: input.id }, json: { enabled: input.enabled } })),
    affects: [['rules']],
    update: (queryClient, { id, enabled }) =>
      updateList<Rule>(queryClient, ['rules'], (rules) => rules.map((rule) => (rule.id === id ? { ...rule, enabled } : rule))),
  });
  const remove = useOptimistic({
    mutationFn: (id: string) => unwrap(client.rules[':id'].$delete({ param: { id } })),
    affects: [['rules']],
    update: (queryClient, id) => updateList<Rule>(queryClient, ['rules'], (rules) => rules.filter((rule) => rule.id !== id)),
  });
  const reorder = useOptimistic({
    mutationFn: (ids: string[]) => unwrap(client.rules.order.$put({ json: { ids } })),
    affects: [['rules']],
    update: (queryClient, ids) => updateList<Rule>(queryClient, ['rules'], (rules) => inOrder(rules, ids)),
  });
  // The server works out what changes, so this one waits for its answer.
  const queryClient = useQueryClient();
  const apply = useMutation({ mutationFn: () => applyRules(queryClient) });
  const list = rules.data ?? [];

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Rules"
        extra={
          <>
            <Button
              icon={<PlayCircleOutlined aria-hidden />}
              loading={apply.isPending}
              onClick={() => apply.mutate()}
              title="Renames payees, and sets categories on transactions that don’t have one"
            >
              Apply rules
            </Button>
            <Button type="primary" icon={<PlusOutlined aria-hidden />} onClick={() => setEditing('new')}>
              Add rule
            </Button>
          </>
        }
      />
      <Muted>
        New bank transactions are checked against each rule from the top down. The first rule that matches and renames the payee renames it;
        then the first that matches and sets a category sets it, going by the new name. Rules beat the category you last used for a payee.
        They never change a category you chose yourself.
      </Muted>
      {rules.error && <Alert type="error" title={rules.error.message} />}

      <Table<Rule>
        scroll={{ x: 'max-content' }}
        rowKey="id"
        dataSource={list}
        loading={rules.isPending}
        pagination={false}
        onRow={rowTestId((rule) => `rule-${rule.name}`)}
        locale={{ emptyText: rules.data ? 'No rules yet.' : ' ' }}
        columns={[
          {
            title: 'Order',
            key: 'order',
            width: 90,
            render: (_, rule, index) => (
              <MoveButtons
                name={rule.name}
                first={index === 0}
                last={index === list.length - 1}
                disabled={isUnsaved(rule.id)}
                onMove={(by) => reorder.mutate(moved(list, index, by).map((item) => item.id))}
              />
            ),
          },
          {
            title: 'Rule',
            key: 'rule',
            render: (_, rule) => (
              <>
                <Typography.Text strong>{rule.name}</Typography.Text>
                {describeConditions(rule.conditions, accounts.data ?? []).map((line, position) => (
                  <div key={position}>
                    <Muted small>{line}</Muted>
                  </div>
                ))}
              </>
            ),
          },
          {
            title: 'Does',
            key: 'does',
            render: (_, rule) => (
              <Flex vertical gap={4} align="flex-start">
                {rule.payee !== null && <Tag color="purple">Renames to {rule.payee}</Tag>}
                {rule.categoryId !== null && (
                  <Tag color="blue">
                    {categoryName(toChoice(rule.categoryId, rule.transferAccountId), categories.data?.categories ?? [], accounts.data)}
                  </Tag>
                )}
              </Flex>
            ),
          },
          {
            title: 'On',
            key: 'on',
            render: (_, rule) => (
              <Switch
                aria-label={`${rule.name} is on`}
                disabled={isUnsaved(rule.id)}
                checked={rule.enabled}
                onChange={(checked) => toggle.mutate({ id: rule.id, enabled: checked })}
              />
            ),
          },
          {
            key: 'actions',
            align: 'right',
            render: (_, rule) => (
              <Flex gap={4} justify="flex-end">
                <Button
                  type="text"
                  icon={<EditOutlined aria-hidden />}
                  aria-label={`Edit ${rule.name}`}
                  disabled={isUnsaved(rule.id)}
                  onClick={() => setEditing(rule)}
                />
                <DeleteButton
                  label={`Delete ${rule.name}`}
                  warning={`Delete the rule ${rule.name}? Transactions it already categorised keep their category.`}
                  disabled={isUnsaved(rule.id)}
                  onConfirm={() => remove.mutate(rule.id)}
                />
              </Flex>
            ),
          },
        ]}
      />

      <Modal
        open={editing !== null}
        onCancel={() => setEditing(null)}
        title={editing === 'new' ? 'Add rule' : 'Edit rule'}
        width={900}
        footer={null}
        destroyOnHidden
      >
        {editing !== null && <RuleForm rule={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Modal>
    </Flex>
  );
}
