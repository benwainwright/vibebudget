import type { Category, CategoryGroup, SpendingRow } from '@budget/core';
import { Alert, Group, Loader, SegmentedControl, Stack, Table, Tabs, Text, Title } from '@mantine/core';
import { IconTable } from '@tabler/icons-react';
import { Fragment, useState } from 'react';
import { useSearchParams } from 'react-router';
import { money } from '../format.ts';
import { reportMonths, useCategories, useSpending } from '../queries.ts';

/** "Dec 26": short enough for a column a month. */
export const shortMonth = (month: string) =>
  new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));

interface Section {
  name: string;
  rows: { name: string; row: SpendingRow }[];
}

/**
 * Puts the report's rows under their category groups, in the order the budget
 * shows them. Spending without a category, or in a category since deleted,
 * goes last.
 */
export function arrange(rows: SpendingRow[], groups: CategoryGroup[], categories: Category[]): Section[] {
  const byCategory = new Map(rows.map((row) => [row.categoryId, row]));
  const sections: Section[] = [...groups]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((group) => ({
      name: group.name,
      rows: categories
        .filter((category) => category.groupId === group.id && byCategory.has(category.id))
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((category) => ({ name: category.name, row: byCategory.get(category.id) as SpendingRow })),
    }));
  const known = new Set(
    categories.filter((category) => groups.some((group) => group.id === category.groupId)).map((category) => category.id),
  );
  const other = rows
    .filter((row) => row.categoryId === null || !known.has(row.categoryId))
    .map((row) => ({ name: row.categoryId === null ? 'Uncategorised' : 'A deleted category', row }));
  return [...sections, { name: 'Other', rows: other }].filter((section) => section.rows.length > 0);
}

const add = (rows: SpendingRow[], count: number) =>
  Array.from({ length: count }, (_, index) => rows.reduce((total, row) => total + (row.amounts[index] as number), 0));

const RANGES = ['6', '12', '24'] as const;

/** Money spent in each category, a column for each month. */
function SpendingTable() {
  const [range, setRange] = useState<(typeof RANGES)[number]>('12');
  const { from, to } = reportMonths(Number(range));
  const report = useSpending(from, to);
  const categories = useCategories();

  const cell = (amount: number, strong = false) => (
    <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }} fw={strong ? 600 : undefined} c={amount === 0 ? 'dimmed' : undefined}>
      {amount === 0 ? '–' : money(amount)}
    </Table.Td>
  );
  const totals = (amounts: number[], strong = false) => {
    const total = amounts.reduce((sum, amount) => sum + amount, 0);
    return (
      <>
        {amounts.map((amount, index) => (
          <Fragment key={index}>{cell(amount, strong)}</Fragment>
        ))}
        {cell(total, true)}
        {cell(Math.round(total / amounts.length), strong)}
      </>
    );
  };

  const data = report.data ?? { months: [], rows: [] };
  const months = data.months;
  const sections = arrange(data.rows, categories.data?.groups ?? [], categories.data?.categories ?? []);

  return (
    <Stack>
      <Group justify="space-between">
        <Text c="dimmed" size="sm">
          What went out of each category, after refunds. Income and transfers between accounts aren’t spending.
        </Text>
        <SegmentedControl
          aria-label="Months shown"
          value={range}
          onChange={(value) => setRange(value as (typeof RANGES)[number])}
          data={RANGES.map((value) => ({ value, label: `${value} months` }))}
        />
      </Group>
      {report.error && <Alert color="red">{report.error.message}</Alert>}
      {report.isPending && (
        <Group justify="center">
          <Loader size="sm" />
        </Group>
      )}
      {report.data && sections.length === 0 && <Text c="dimmed">No spending in these months.</Text>}
      {sections.length > 0 && (
        <Table.ScrollContainer minWidth={600} type="native">
          <Table striped highlightOnHover withColumnBorders stickyHeader aria-label="Spending by category and month">
            <Table.Thead>
              <Table.Tr>
                <Table.Th miw={180} style={{ position: 'sticky', left: 0, background: 'var(--mantine-color-body)', zIndex: 1 }}>
                  Category
                </Table.Th>
                {months.map((month) => (
                  <Table.Th key={month} ta="right" style={{ whiteSpace: 'nowrap' }}>
                    {shortMonth(month)}
                  </Table.Th>
                ))}
                <Table.Th ta="right">Total</Table.Th>
                <Table.Th ta="right">Average</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {sections.map((section) => (
                <Fragment key={section.name}>
                  <Table.Tr bg="var(--mantine-color-default-hover)" data-testid={`group-${section.name}`}>
                    <Table.Td fw={600} style={{ position: 'sticky', left: 0, background: 'inherit' }}>
                      {section.name}
                    </Table.Td>
                    {totals(
                      add(
                        section.rows.map((item) => item.row),
                        months.length,
                      ),
                      true,
                    )}
                  </Table.Tr>
                  {section.rows.map((item) => (
                    <Table.Tr key={String(item.row.categoryId)} data-testid={`row-${item.name}`}>
                      <Table.Td pl="lg" style={{ position: 'sticky', left: 0, background: 'var(--mantine-color-body)' }}>
                        {item.name}
                      </Table.Td>
                      {totals(item.row.amounts)}
                    </Table.Tr>
                  ))}
                </Fragment>
              ))}
            </Table.Tbody>
            <Table.Tfoot>
              <Table.Tr data-testid="row-total">
                <Table.Th style={{ position: 'sticky', left: 0, background: 'var(--mantine-color-body)' }}>Total spent</Table.Th>
                {totals(add(data.rows, months.length), true)}
              </Table.Tr>
            </Table.Tfoot>
          </Table>
        </Table.ScrollContainer>
      )}
    </Stack>
  );
}

const TABS = ['spending'] as const;

/** Reports, a tab each. */
export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((value) => value === params.get('tab')) ?? 'spending';
  return (
    <Stack>
      <Title order={2}>Reports</Title>
      <Tabs value={tab} onChange={(value) => setParams({ tab: value as string })} keepMounted={false}>
        <Tabs.List>
          <Tabs.Tab value="spending" leftSection={<IconTable size={16} />}>
            Spending by category
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="spending" pt="md">
          <SpendingTable />
        </Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
