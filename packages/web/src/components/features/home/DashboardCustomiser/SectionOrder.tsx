import { Flex } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { SortableList } from '#src/components/core/Sortable/SortableList.tsx';
import { SectionRow } from './SectionRow/SectionRow.tsx';
import type { DashboardCustomiserProperties } from './DashboardCustomiser.tsx';

type SectionOrderProperties = Readonly<Pick<DashboardCustomiserProperties, 'layout' | 'shownOrder' | 'onChange'>>;

export function SectionOrder({ layout, shownOrder, onChange }: SectionOrderProperties) {
  return (
    <Flex vertical gap={8}>
      <Muted small>Drag the sections into the order you want, and switch off any you don’t.</Muted>
      <SortableList
        ids={shownOrder}
        onReorder={(order) => {
          onChange({ ...layout, order });
        }}
      >
        <div role="list" aria-label="Sections">
          {shownOrder.map((id) => (
            <SectionRow key={id} id={id} layout={layout} onChange={onChange} />
          ))}
        </div>
      </SortableList>
    </Flex>
  );
}
