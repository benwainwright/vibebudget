import { ruleSchema, type Condition, type Rule } from '@budget/core';
import { ActionIcon, Alert, Badge, Button, Group, Modal, Stack, Switch, Table, Text, TextInput, Title } from '@mantine/core';
import { IconArrowDown, IconArrowUp, IconPencil, IconPlayerPlay, IconPlus } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../api.ts';
import { inOrder, isUnsaved, tempId, updateList } from '../cache.ts';
import { CategorySelect, fromChoice, toChoice } from '../components/CategorySelect.tsx';
import { DeleteButton } from '../components/DeleteButton.tsx';
import { ConditionsEditor } from '../components/ConditionsEditor.tsx';
import { MatchPreview } from '../components/MatchPreview.tsx';
import { blankCondition, categoryName, describeCondition, firstProblem, moved } from '../conditions.ts';
import { notifyError, notifySuccess } from '../notify.ts';
import { IMPORTED_DATA, useAccounts, useCategories, useOptimistic, useRules } from '../queries.ts';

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
  const save = useOptimistic({
    mutationFn: (input: RuleFields) =>
      rule ? unwrap(client.rules[':id'].$patch({ param: { id: rule.id }, json: input })) : unwrap(client.rules.$post({ json: input })),
    affects: [['rules']],
    update: (queryClient, input) =>
      updateList<Rule>(queryClient, ['rules'], (rules) =>
        rule
          ? rules.map((existing) => (existing.id === rule.id ? { ...existing, ...input } : existing))
          : [...rules, { id: tempId(), sortOrder: Number.MAX_SAFE_INTEGER, ...input }],
      ),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const { categoryId, transferAccountId } = fromChoice(choice);
    const input = { name, conditions, categoryId, transferAccountId, payee: payee.trim() || null, enabled };
    const problem = firstProblem(ruleSchema.safeParse(input));
    if (problem) {
      notifyError(new Error(problem));
      return;
    }
    save.mutate(input);
    onDone();
  };

  return (
    <form onSubmit={submit} aria-label="Rule">
      <Stack>
        <TextInput label="Name" value={name} onChange={(event) => setName(event.currentTarget.value)} />
        <ConditionsEditor value={conditions} accounts={accounts.data ?? []} onChange={setConditions} />
        <MatchPreview conditions={conditions} />
        <TextInput
          label="Change payee to"
          description="Leave blank to keep the bank’s name"
          value={payee}
          onChange={(event) => setPayee(event.currentTarget.value)}
        />
        <CategorySelect
          label="Set category to"
          hideLabel={false}
          value={choice}
          groups={categories.data?.groups ?? []}
          categories={categories.data?.categories ?? []}
          transferAccounts={(accounts.data ?? []).filter((account) => !account.closed)}
          onChange={setChoice}
        />
        <Switch label="Rule is on" checked={enabled} onChange={(event) => setEnabled(event.currentTarget.checked)} />
        <Button type="submit">Save rule</Button>
      </Stack>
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
  const apply = useMutation({
    mutationFn: () => unwrap(client.rules.apply.$post()),
    onSuccess: ({ categorised, linked }) =>
      notifySuccess(
        `Categorised ${categorised} transaction${categorised === 1 ? '' : 's'}` +
          (linked > 0 ? ` and linked ${linked} to recurring transactions` : ''),
      ),
    onError: notifyError,
    onSettled: () => Promise.all(IMPORTED_DATA.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
  const list = rules.data ?? [];

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Rules</Title>
        <Group>
          <Button variant="default" leftSection={<IconPlayerPlay size={16} />} loading={apply.isPending} onClick={() => apply.mutate()}>
            Apply to uncategorised
          </Button>
          <Button leftSection={<IconPlus size={16} />} onClick={() => setEditing('new')}>
            Add rule
          </Button>
        </Group>
      </Group>
      <Text c="dimmed" size="sm">
        New bank transactions are checked against each rule from the top down. The first rule that matches and renames the payee renames it;
        then the first that matches and sets a category sets it, going by the new name. Rules beat the category you last used for a payee.
        They never change a category you chose yourself.
      </Text>
      {rules.error && <Alert color="red">{rules.error.message}</Alert>}

      <Table>
        <Table.Thead>
          <Table.Tr>
            <Table.Th w={80}>Order</Table.Th>
            <Table.Th>Rule</Table.Th>
            <Table.Th>Does</Table.Th>
            <Table.Th>On</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {list.map((rule, index) => (
            <Table.Tr key={rule.id} data-testid={`rule-${rule.name}`}>
              <Table.Td>
                <Group gap={2}>
                  <ActionIcon
                    variant="subtle"
                    aria-label={`Move ${rule.name} up`}
                    disabled={index === 0 || isUnsaved(rule.id)}
                    onClick={() => reorder.mutate(moved(list, index, -1).map((item) => item.id))}
                  >
                    <IconArrowUp size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    aria-label={`Move ${rule.name} down`}
                    disabled={index === list.length - 1 || isUnsaved(rule.id)}
                    onClick={() => reorder.mutate(moved(list, index, 1).map((item) => item.id))}
                  >
                    <IconArrowDown size={16} />
                  </ActionIcon>
                </Group>
              </Table.Td>
              <Table.Td>
                <Text size="sm" fw={500}>
                  {rule.name}
                </Text>
                {rule.conditions.map((condition, position) => (
                  <Text key={position} size="xs" c="dimmed">
                    {describeCondition(condition, accounts.data ?? [])}
                  </Text>
                ))}
              </Table.Td>
              <Table.Td>
                <Stack gap={4} align="flex-start">
                  {rule.payee !== null && (
                    <Badge variant="light" color="grape" style={{ textTransform: 'none' }}>
                      Renames to {rule.payee}
                    </Badge>
                  )}
                  {rule.categoryId !== null && (
                    <Badge variant="light">
                      {categoryName(toChoice(rule.categoryId, rule.transferAccountId), categories.data?.categories ?? [], accounts.data)}
                    </Badge>
                  )}
                </Stack>
              </Table.Td>
              <Table.Td>
                <Switch
                  aria-label={`${rule.name} is on`}
                  disabled={isUnsaved(rule.id)}
                  checked={rule.enabled}
                  onChange={(event) => toggle.mutate({ id: rule.id, enabled: event.currentTarget.checked })}
                />
              </Table.Td>
              <Table.Td>
                <Group gap={4} justify="end" wrap="nowrap">
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    aria-label={`Edit ${rule.name}`}
                    disabled={isUnsaved(rule.id)}
                    onClick={() => setEditing(rule)}
                  >
                    <IconPencil size={16} />
                  </ActionIcon>
                  <DeleteButton
                    label={`Delete ${rule.name}`}
                    warning={`Delete the rule ${rule.name}? Transactions it already categorised keep their category.`}
                    disabled={isUnsaved(rule.id)}
                    onConfirm={() => remove.mutate(rule.id)}
                  />
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {rules.data?.length === 0 && <Text c="dimmed">No rules yet.</Text>}

      <Modal
        opened={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add rule' : 'Edit rule'}
        size="xl"
        closeButtonProps={{ 'aria-label': 'Close' }}
      >
        {editing !== null && <RuleForm rule={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Modal>
    </Stack>
  );
}
