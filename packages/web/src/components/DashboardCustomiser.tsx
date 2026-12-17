import type { DashboardLayout, DashboardSection } from '@budget/core';
import { HolderOutlined } from '@ant-design/icons';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button, Drawer, Flex, Grid, Select, Switch, Typography } from 'antd';
import { useCategories } from '../queries.ts';
import { PushSwitch } from './PushSwitch.tsx';
import { Muted, MoveButtons } from '../ui.tsx';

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

/** The order once a section is dropped on another's place. */
export function dropped(order: readonly DashboardSection[], { active, over }: Pick<DragEndEvent, 'active' | 'over'>): DashboardSection[] {
  if (!over || active.id === over.id) return [...order];
  return arrayMove([...order], order.indexOf(active.id as DashboardSection), order.indexOf(over.id as DashboardSection));
}

function SectionRow({
  id,
  index,
  layout,
  onChange,
}: {
  id: DashboardSection;
  index: number;
  layout: DashboardLayout;
  onChange: (layout: DashboardLayout) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition } = useSortable({ id });
  const name = SECTION_NAMES[id];
  const shown = !layout.hidden.includes(id);
  return (
    <div
      ref={setNodeRef}
      className="customise-row"
      data-testid={`section-${id}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <Button
        ref={setActivatorNodeRef}
        type="text"
        icon={<HolderOutlined aria-hidden />}
        aria-label={`Drag ${name}`}
        style={{ cursor: 'grab', touchAction: 'none' }}
        {...attributes}
        {...listeners}
      />
      <Typography.Text style={{ flex: 1 }} type={shown ? undefined : 'secondary'}>
        {name}
      </Typography.Text>
      <MoveButtons
        name={name}
        first={index === 0}
        last={index === layout.order.length - 1}
        onMove={(by) => onChange({ ...layout, order: arrayMove(layout.order, index, index + by) })}
      />
      <Switch
        size="small"
        aria-label={`Show ${name}`}
        checked={shown}
        onChange={(show) =>
          onChange({ ...layout, hidden: show ? layout.hidden.filter((hidden) => hidden !== id) : [...layout.hidden, id] })
        }
      />
    </div>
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
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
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
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={(event) => onChange({ ...layout, order: dropped(layout.order, event) })}
          >
            <SortableContext items={layout.order} strategy={verticalListSortingStrategy}>
              <div role="list" aria-label="Sections">
                {layout.order.map((id, index) => (
                  <div role="listitem" key={id}>
                    <SectionRow id={id} index={index} layout={layout} onChange={onChange} />
                  </div>
                ))}
              </div>
            </SortableContext>
          </DndContext>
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
