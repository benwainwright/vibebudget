import type { DashboardLayout, DashboardSection } from '@budget/core';
import { DragHandle, SortableItem, SortableList } from './Sortable.tsx';
import { Drawer, Flex, Grid, Select, Switch, Typography } from 'antd';
import { useCategories } from '../queries.ts';
import { PushSwitch } from './PushSwitch.tsx';
import { Muted } from '../ui.tsx';

/** What each section is called. */
export const SECTION_NAMES: Record<DashboardSection, string> = {
  accounts: 'Accounts',
  waiting: 'Waiting for the bank',
  forecast: 'Forecast',
  overspent: 'Overspent categories',
  uncategorised: 'To categorise',
  upcoming: 'Coming up',
  schedules: 'Possible scheduled transactions',
  bills: 'Bills at risk',
  summary: 'Budget summary',
};

function SectionRow({
  id,
  layout,
  onChange,
}: {
  id: DashboardSection;
  layout: DashboardLayout;
  onChange: (layout: DashboardLayout) => void;
}) {
  const name = SECTION_NAMES[id];
  const shown = !layout.hidden.includes(id);
  return (
    <SortableItem id={id} role="listitem" className="customise-row" data-testid={`section-${id}`}>
      <DragHandle name={name} />
      <Typography.Text style={{ flex: 1 }} type={shown ? undefined : 'secondary'}>
        {name}
      </Typography.Text>
      <Switch
        size="small"
        aria-label={`Show ${name}`}
        checked={shown}
        onChange={(show) =>
          onChange({ ...layout, hidden: show ? layout.hidden.filter((hidden) => hidden !== id) : [...layout.hidden, id] })
        }
      />
    </SortableItem>
  );
}

/** Puts the home page's sections in order, shows and hides them, and picks the budget summary's categories. */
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
  const narrow = Grid.useBreakpoint().md === false;
  const categories = useCategories();
  const groups = [...(categories.data?.groups ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const all = categories.data?.categories ?? [];
  const options = groups.map((group) => ({
    label: group.name,
    title: group.name,
    options: all
      .filter((category) => category.groupId === group.id && !category.hidden)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((category) => ({ value: category.id, label: category.name })),
  }));

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Customise the home page"
      placement={narrow ? 'bottom' : 'right'}
      size={narrow ? '85%' : 420}
      destroyOnHidden
    >
      <Flex vertical gap={20}>
        <Flex vertical gap={8}>
          <Muted small>Drag the sections into the order you want, and switch off any you don’t.</Muted>
          <SortableList ids={layout.order} onReorder={(order) => onChange({ ...layout, order })}>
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
            onChange={(chosen: string[]) => onChange({ ...layout, categories: chosen })}
            style={{ width: '100%' }}
          />
        </Flex>
        <Flex vertical gap={6}>
          <Typography.Text strong>Notifications</Typography.Text>
          <PushSwitch />
        </Flex>
      </Flex>
    </Drawer>
  );
}
