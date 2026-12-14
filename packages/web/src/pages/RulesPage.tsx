import { ruleSchema, type Condition, type Rule } from '@budget/core';
import { ActionIcon, Alert, Badge, Button, Group, Modal, Stack, Switch, Table, Text, TextInput, Title } from '@mantine/core';
import { IconArrowDown, IconArrowUp, IconPencil, IconPlayerPlay, IconPlus, IconTrash } from '@tabler/icons-react';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../api.ts';
import { CategorySelect } from '../components/CategorySelect.tsx';
import { ConditionsEditor } from '../components/ConditionsEditor.tsx';
import { MatchPreview } from '../components/MatchPreview.tsx';
import { blankCondition, categoryName, describeCondition, firstProblem, moved } from '../conditions.ts';
import { notifyError, notifySuccess } from '../notify.ts';
import { useAccounts, useAction, useCategories, useRules } from '../queries.ts';

function RuleForm({ rule, onDone }: { rule: Rule | null; onDone: () => void }) {
  const accounts = useAccounts();
  const categories = useCategories();
  const [name, setName] = useState(rule?.name ?? '');
  const [conditions, setConditions] = useState<Condition[]>(rule?.conditions ?? [blankCondition('text')]);
  const [categoryId, setCategoryId] = useState<string | null>(rule?.categoryId ?? null);
  const [enabled, setEnabled] = useState(rule?.enabled ?? true);
  const save = useAction((input: { name: string; conditions: Condition[]; categoryId: string; enabled: boolean }) =>
    rule
      ? unwrap(client.rules[':id'].$patch({ param: { id: rule.id }, json: input }))
      : unwrap(client.rules.$post({ json: input })),
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (categoryId === null) {
      notifyError(new Error('Choose the category this rule sets'));
      return;
    }
    const input = { name, conditions, categoryId, enabled };
    const problem = firstProblem(ruleSchema.safeParse(input));
    if (problem) {
      notifyError(new Error(problem));
      return;
    }
    await save.mutateAsync(input).then(onDone, notifyError);
  };

  return (
    <form onSubmit={submit} aria-label="Rule">
      <Stack>
        <TextInput label="Name" value={name} onChange={(event) => setName(event.currentTarget.value)} />
        <ConditionsEditor value={conditions} accounts={accounts.data ?? []} onChange={setConditions} />
        <MatchPreview conditions={conditions} />
        <CategorySelect
          label="Set category to"
          hideLabel={false}
          value={categoryId}
          groups={categories.data?.groups ?? []}
          categories={categories.data?.categories ?? []}
          onChange={setCategoryId}
        />
        <Switch label="Rule is on" checked={enabled} onChange={(event) => setEnabled(event.currentTarget.checked)} />
        <Button type="submit" loading={save.isPending}>
          Save rule
        </Button>
      </Stack>
    </form>
  );
}

export function RulesPage() {
  const rules = useRules();
  const accounts = useAccounts();
  const categories = useCategories();
  const [editing, setEditing] = useState<Rule | 'new' | null>(null);
  const toggle = useAction((input: { id: string; enabled: boolean }) =>
    unwrap(client.rules[':id'].$patch({ param: { id: input.id }, json: { enabled: input.enabled } })),
  );
  const remove = useAction((id: string) => unwrap(client.rules[':id'].$delete({ param: { id } })));
  const reorder = useAction((ids: string[]) => unwrap(client.rules.order.$put({ json: { ids } })));
  const apply = useAction(() => unwrap(client.rules.apply.$post()));
  const list = rules.data ?? [];

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Rules</Title>
        <Group>
          <Button
            variant="default"
            leftSection={<IconPlayerPlay size={16} />}
            loading={apply.isPending}
            onClick={() =>
              apply.mutate(undefined, {
                onSuccess: ({ categorised, linked }) =>
                  notifySuccess(
                    `Categorised ${categorised} transaction${categorised === 1 ? '' : 's'}` +
                      (linked > 0 ? ` and linked ${linked} to recurring transactions` : ''),
                  ),
                onError: notifyError,
              })
            }
          >
            Apply to uncategorised
          </Button>
          <Button leftSection={<IconPlus size={16} />} onClick={() => setEditing('new')}>
            Add rule
          </Button>
        </Group>
      </Group>
      <Text c="dimmed" size="sm">
        New bank transactions are checked against each rule from the top down, and the first rule that matches sets the
        category. Rules beat the category you last used for a payee. They never change a category you chose yourself.
      </Text>
      {rules.error && <Alert color="red">{rules.error.message}</Alert>}

      <Table>
        <Table.Thead>
          <Table.Tr>
            <Table.Th w={80}>Order</Table.Th>
            <Table.Th>Rule</Table.Th>
            <Table.Th>Sets category</Table.Th>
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
                    disabled={index === 0}
                    onClick={() => reorder.mutate(moved(list, index, -1).map((item) => item.id), { onError: notifyError })}
                  >
                    <IconArrowUp size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    aria-label={`Move ${rule.name} down`}
                    disabled={index === list.length - 1}
                    onClick={() => reorder.mutate(moved(list, index, 1).map((item) => item.id), { onError: notifyError })}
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
                <Badge variant="light">{categoryName(rule.categoryId, categories.data?.categories ?? [])}</Badge>
              </Table.Td>
              <Table.Td>
                <Switch
                  aria-label={`${rule.name} is on`}
                  checked={rule.enabled}
                  onChange={(event) => toggle.mutate({ id: rule.id, enabled: event.currentTarget.checked }, { onError: notifyError })}
                />
              </Table.Td>
              <Table.Td>
                <Group gap={4} justify="end" wrap="nowrap">
                  <ActionIcon variant="subtle" color="gray" aria-label={`Edit ${rule.name}`} onClick={() => setEditing(rule)}>
                    <IconPencil size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    aria-label={`Delete ${rule.name}`}
                    onClick={() => remove.mutate(rule.id, { onError: notifyError })}
                  >
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {rules.data?.length === 0 && <Text c="dimmed">No rules yet.</Text>}

      <Modal opened={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add rule' : 'Edit rule'}
        size="xl"
        closeButtonProps={{ 'aria-label': 'Close' }}
      >
        {editing !== null && <RuleForm rule={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Modal>
    </Stack>
  );
}
