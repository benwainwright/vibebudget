import styles from './SectionRow.module.css';
import { type DashboardSection, type DashboardLayout, valueFor, definedOnly } from '@budget/core';
import { SECTION_NAMES } from '#src/components/features/home/DashboardCustomiser/section-names.ts';
import { SortableItem } from '#src/components/core/Sortable/SortableItem/SortableItem.tsx';
import { DragHandle } from '#src/components/core/Sortable/DragHandle/DragHandle.tsx';
import { Typography, Switch } from 'antd';

interface SectionRowProperties {
  readonly id: DashboardSection;
  readonly layout: DashboardLayout;
  readonly onChange: (layout: DashboardLayout) => void;
}

export function SectionRow({ id, layout, onChange }: SectionRowProperties) {
  const name = valueFor(SECTION_NAMES, id);
  const isShown = !layout.hidden.includes(id);
  return (
    <SortableItem
      id={id}
      role="listitem"
      className={styles['customiseRow']}
      data-testid={`section-${id}`}
    >
      <DragHandle name={name} />
      <Typography.Text
        style={{ flex: 1 }}
        {...definedOnly({ type: isShown ? undefined : 'secondary' })}
      >
        {name}
      </Typography.Text>
      <Switch
        size="small"
        aria-label={`Show ${name}`}
        checked={isShown}
        onChange={(show) => {
          onChange({
            ...layout,
            hidden: show ? layout.hidden.filter((hidden) => hidden !== id) : [...layout.hidden, id],
          });
        }}
      />
    </SortableItem>
  );
}
