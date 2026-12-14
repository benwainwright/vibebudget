import type { Condition, Transaction } from '@budget/core';
import { Button, Group, Stack, Table, Text } from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { client, unwrap } from '../api.ts';
import { amountColor, formatDate, money } from '../format.ts';

/** Shows which saved transactions some conditions would match, so you can check them before saving. */
export function MatchPreview({ conditions }: { conditions: Condition[] }) {
  const preview = useMutation({
    mutationFn: (input: Condition[]) => unwrap(client.rules.preview.$post({ json: { conditions: input } })),
  });
  const result = preview.data as { count: number; examples: Transaction[] } | undefined;

  return (
    <Stack gap="xs">
      <Group>
        <Button
          variant="default"
          size="xs"
          leftSection={<IconSearch size={14} />}
          loading={preview.isPending}
          disabled={conditions.length === 0}
          onClick={() => preview.mutate(conditions)}
        >
          Preview matches
        </Button>
        {result && (
          <Text size="sm" data-testid="match-count">
            Matches {result.count} saved transaction{result.count === 1 ? '' : 's'}
            {result.count > result.examples.length ? `, latest ${result.examples.length} shown` : ''}
          </Text>
        )}
        {preview.error && (
          <Text size="sm" c="red">
            {preview.error.message}
          </Text>
        )}
      </Group>
      {result && result.examples.length > 0 && (
        <Table fz="xs" withTableBorder>
          <Table.Tbody>
            {result.examples.map((transaction) => (
              <Table.Tr key={transaction.id}>
                <Table.Td>{formatDate(transaction.date)}</Table.Td>
                <Table.Td>{transaction.payee}</Table.Td>
                <Table.Td ta="right" c={amountColor(transaction.amount)}>
                  {money(transaction.amount)}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Stack>
  );
}
