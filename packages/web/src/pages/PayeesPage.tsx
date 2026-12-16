import type { PayeeSummary } from '@budget/core';
import { Alert, Autocomplete, Badge, Button, Checkbox, Group, Modal, Stack, Table, Text, TextInput, Title } from '@mantine/core';
import { IconArrowMerge, IconSearch } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../api.ts';
import { formatDate } from '../format.ts';
import { notifyError, notifySuccess } from '../notify.ts';
import { IMPORTED_DATA, usePayees } from '../queries.ts';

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
      <Stack>
        <Text size="sm">
          Merging {payees.map((payee) => payee.name).join(', ')}.
        </Text>
        <Autocomplete
          label="Name to keep"
          data={payees.map((payee) => payee.name)}
          value={name}
          onChange={setName}
          required
        />
        <Checkbox
          label="Add rules so future transactions with these payees get this name"
          checked={addRules}
          onChange={(event) => setAddRules(event.currentTarget.checked)}
        />
        <Button type="submit" loading={merge.isPending} disabled={name.trim() === ''}>
          Merge
        </Button>
      </Stack>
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
  const toggle = (name: string, on: boolean) => setSelected((current) => (on ? [...current, name] : current.filter((other) => other !== name)));

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Payees</Title>
        <Button leftSection={<IconArrowMerge size={16} />} disabled={chosen.length < 2} onClick={() => setMerging(true)}>
          Merge {chosen.length > 1 ? `${chosen.length} payees` : 'payees'}
        </Button>
      </Group>
      <Text c="dimmed" size="sm">
        Choose payees that are really the same one and merge them. Their transactions get one name, and rules rename
        future ones as they arrive. You can change those rules on the Rules page.
      </Text>
      {payees.error && <Alert color="red">{payees.error.message}</Alert>}
      <TextInput
        placeholder="Search payees"
        aria-label="Search payees"
        leftSection={<IconSearch size={16} />}
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
      />
      <Table highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th w={40} />
            <Table.Th>Payee</Table.Th>
            <Table.Th ta="right">Transactions</Table.Th>
            <Table.Th>Last seen</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {shown.map((payee) => (
            <Table.Tr key={payee.name} data-testid={`payee-${payee.name}`}>
              <Table.Td>
                <Checkbox
                  aria-label={`Choose ${payee.name}`}
                  checked={selected.includes(payee.name)}
                  onChange={(event) => toggle(payee.name, event.currentTarget.checked)}
                />
              </Table.Td>
              <Table.Td>
                <Group gap="xs">
                  <Text size="sm">{payee.name}</Text>
                  {payee.renamedFrom > 0 && (
                    <Badge size="xs" variant="light" color="grape" style={{ textTransform: 'none' }}>
                      {payee.renamedFrom} rule{payee.renamedFrom === 1 ? '' : 's'} rename to this
                    </Badge>
                  )}
                </Group>
              </Table.Td>
              <Table.Td ta="right">{payee.count}</Table.Td>
              <Table.Td>{formatDate(payee.lastDate)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {payees.data && shown.length === 0 && <Text c="dimmed">{all.length === 0 ? 'No payees yet.' : 'No payees match.'}</Text>}

      <Modal opened={merging} onClose={() => setMerging(false)} title="Merge payees" closeButtonProps={{ 'aria-label': 'Close' }}>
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
    </Stack>
  );
}
