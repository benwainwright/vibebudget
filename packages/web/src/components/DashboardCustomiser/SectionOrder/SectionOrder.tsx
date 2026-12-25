import { Flex } from 'antd';
import { Muted } from '../../Muted/Muted.tsx';
import { SortableList } from '../../Sortable/SortableList/SortableList.tsx';
import { SectionRow } from '../SectionRow/SectionRow.tsx';
import type { DashboardCustomiserProperties } from '../DashboardCustomiser.tsx';

type SectionOrderProperties = Readonly<Pick<DashboardCustomiserProperties, 'layout' | 'onChange'>>;

export function SectionOrder({ layout, onChange }: SectionOrderProperties) {
  return (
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
  );
}
