import type { DashboardLayout } from '@budget/core';
import { useCategories } from '../../queries/use-queries.ts';
import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { Flex, Typography, Select } from 'antd';
import { Muted } from '../Muted/Muted.tsx';
import { SortableList } from '../Sortable/SortableList/SortableList.tsx';
import { SectionRow } from './SectionRow/SectionRow.tsx';

export function DashboardCustomiser({
  open,
  layout,
  onChange,
  onClose,
}: {
  open: boolean;
  layout: DashboardLayout;
  onChange: (layout: DashboardLayout) => void;
  onClose: () => void;
}) {
  const categories = useCategories();
  const groups = (categories.data?.groups ?? []).toSorted((first, second) => first.sortOrder - second.sortOrder);
  const all = categories.data?.categories ?? [];
  const options = groups.map((group) => ({
    label: group.name,
    title: group.name,
    options: all
      .filter((category) => category.groupId === group.id)
      .toSorted((first, second) => first.sortOrder - second.sortOrder)
      .map((category) => ({ value: category.id, label: category.name })),
  }));

  return (
    <SlideIn open={open} onClose={onClose} title="Customise the home page">
      <Flex vertical gap={20}>
        <Flex vertical gap={8}>
          <Muted small>Drag the sections into the order you want, and switch off any you don’t.</Muted>
          <SortableList
            ids={layout.order}
            onReorder={(order) => {
              onChange({ ...layout, order });
            }}
          >
            <div role="list" aria-label="Sections">
              {layout.order.map((id) => (
                <SectionRow key={id} id={id} layout={layout} onChange={onChange} />
              ))}
            </div>
          </SortableList>
        </Flex>
        <Flex vertical gap={6}>
          <Typography.Text strong>In the budget summary</Typography.Text>
          <Select
            mode="multiple"
            aria-label="Categories in the budget summary"
            placeholder="Choose categories"
            value={layout.categories}
            options={options}
            optionFilterProp="label"
            onChange={(chosen: string[]) => {
              onChange({ ...layout, categories: chosen });
            }}
            style={{ width: '100%' }}
          />
        </Flex>
      </Flex>
    </SlideIn>
  );
}
