import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DragHandle } from '#src/components/core/Sortable/DragHandle/DragHandle.tsx';
import { SortableItem } from '#src/components/core/Sortable/SortableItem/SortableItem.tsx';
import { SortableList } from '#src/components/core/Sortable/SortableList.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: SortableList<string>,
  args: { ids: ['Rent', 'Food', 'Holidays'], onReorder: fn(), children: null },
  render: ({ ids, onReorder }) => (
    <Remembered
      start={ids}
      onChange={(next) => {
        onReorder([...next]);
      }}
    >
      {(order, setOrder) => (
        <SortableList ids={order} onReorder={setOrder}>
          {order.map((name) => (
            <SortableItem key={name} id={name}>
              <DragHandle name={name} /> {name}
            </SortableItem>
          ))}
        </SortableList>
      )}
    </Remembered>
  ),
} satisfies Meta<typeof SortableList<string>>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
