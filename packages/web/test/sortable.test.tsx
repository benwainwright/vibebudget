import type * as DndCore from '@dnd-kit/core';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DragHandle } from '#src/components/core/Sortable/DragHandle/DragHandle.tsx';
import {
  draggedOver,
  droppedOn,
  laneCollisions,
  laneOf,
  steppedBy,
} from '#src/components/core/Sortable/lanes.ts';
import { movedBy, reordered } from '#src/components/core/Sortable/reorder.ts';
import { SortableItem } from '#src/components/core/Sortable/SortableItem/SortableItem.tsx';
import { SortableLane } from '#src/components/core/Sortable/SortableLane/SortableLane.tsx';
import { SortableLanes } from '#src/components/core/Sortable/SortableLanes/SortableLanes.tsx';
import { SortableList } from '#src/components/core/Sortable/SortableList.tsx';
import { SortableRow } from '#src/components/core/Sortable/SortableRow/SortableRow.tsx';
import { Dragged } from '#src/pages/BudgetPage/BudgetTable/Dragged/Dragged.tsx';

const dnd = vi.hoisted(() => ({
  current: null as Record<string, ((event: never) => void) | undefined> | null,
}));
vi.mock('@dnd-kit/core', async (original) => {
  const real = await original<typeof DndCore>();
  return {
    ...real,
    DndContext: (properties: Parameters<typeof real.DndContext>[0]) => {
      dnd.current = properties as never;
      return createElement(real.DndContext, properties);
    },
  };
});

const ACROSS = 'x';
const DOWN = 'y';

describe('sortable lists', () => {
  it('works out where a dragged item lands', () => {
    const order = ['a', 'b', 'c'] as const;
    expect(reordered(order, { active: { id: 'c' }, over: { id: 'a' } } as never)).toEqual([
      'c',
      'a',
      'b',
    ]);
    expect(reordered(order, { active: { id: 'c' }, over: { id: 'c' } } as never)).toEqual([
      ...order,
    ]);
    expect(reordered(order, { active: { id: 'c' }, over: null } as never)).toEqual([...order]);
  });

  it('moves an item a place, but not past either end', () => {
    expect(movedBy({ ids: ['a', 'b', 'c'], id: 'b', by: -1 })).toEqual(['b', 'a', 'c']);
    expect(movedBy({ ids: ['a', 'b', 'c'], id: 'b', by: 1 })).toEqual(['a', 'c', 'b']);
    expect(movedBy({ ids: ['a', 'b', 'c'], id: 'a', by: -1 })).toBeNull();
    expect(movedBy({ ids: ['a', 'b', 'c'], id: 'c', by: 1 })).toBeNull();
  });

  it('moves items with the arrow keys on their handles', async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn();
    render(
      <SortableList ids={['a', 'b']} onReorder={onReorder}>
        <SortableItem id="a">
          <DragHandle name="A" />
        </SortableItem>
        <table>
          <tbody>
            <SortableRow data-row-key="b">
              <td>
                <DragHandle name="B" />
              </td>
            </SortableRow>
          </tbody>
        </table>
      </SortableList>,
    );
    screen.getByRole('button', { name: 'Move A' }).focus();
    await user.keyboard('{ArrowUp}{Enter}');
    expect(onReorder).not.toHaveBeenCalled();
    await user.keyboard('{ArrowDown}');
    expect(onReorder).toHaveBeenLastCalledWith(['b', 'a']);
    screen.getByRole('button', { name: 'Move B' }).focus();
    await user.keyboard('{ArrowUp}');
    expect(onReorder).toHaveBeenLastCalledWith(['b', 'a']);
  });

  it('leaves a disabled handle alone', () => {
    render(
      <SortableList ids={['a']} onReorder={() => undefined}>
        <SortableItem id="a" disabled>
          <DragHandle name="A" disabled />
        </SortableItem>
        <table>
          <tbody>
            <SortableRow>
              <td />
            </SortableRow>
          </tbody>
        </table>
      </SortableList>,
    );
    expect(screen.getByRole('button', { name: 'Move A' })).toBeDisabled();
  });
});

const rect = (top: number) => ({
  top,
  left: 0,
  width: 100,
  height: 10,
  bottom: top + 10,
  right: 100,
});

describe('sortable lanes', () => {
  const lanes = [
    { id: 'g1', items: ['a', 'b'] },
    { id: 'g2', items: [] },
    { id: 'g3', items: ['c'] },
  ];

  it('finds the lane an item is in', () => {
    expect(laneOf(lanes, 'c')?.id).toBe('g3');
    expect(laneOf(lanes, 'x')).toBeUndefined();
  });

  it('steps an item within its lane, and over the end into the next', () => {
    expect(steppedBy({ lanes, item: 'b', by: -1 })?.[0]?.items).toEqual(['b', 'a']);
    expect(steppedBy({ lanes, item: 'b', by: 1 })?.map((lane) => lane.items)).toEqual([
      ['a'],
      ['b'],
      ['c'],
    ]);
    expect(steppedBy({ lanes, item: 'c', by: -1 })?.map((lane) => lane.items)).toEqual([
      ['a', 'b'],
      ['c'],
      [],
    ]);
    expect(steppedBy({ lanes, item: 'a', by: -1 })).toBeNull();
    expect(steppedBy({ lanes, item: 'c', by: 1 })).toBeNull();
  });

  it('moves a dragged item into the lane it is over', () => {
    expect(draggedOver({ lanes, item: 'a', over: 'c' }).map((lane) => lane.items)).toEqual([
      ['b'],
      [],
      ['a', 'c'],
    ]);
    expect(draggedOver({ lanes, item: 'a', over: 'g2' }).map((lane) => lane.items)).toEqual([
      ['b'],
      ['a'],
      ['c'],
    ]);
    expect(draggedOver({ lanes, item: 'a', over: 'b' })).toEqual(lanes);
    expect(draggedOver({ lanes, item: 'a', over: null })).toEqual(lanes);
    expect(draggedOver({ lanes, item: 'a', over: 'nowhere' })).toEqual(lanes);
    expect(draggedOver({ lanes, item: 'g1', over: 'g3' })).toEqual(lanes);
  });

  it('drops an item in the place of the one it is over, in its lane', () => {
    expect(droppedOn({ lanes, item: 'b', over: 'a' })[0]?.items).toEqual(['b', 'a']);
    expect(droppedOn({ lanes, item: 'b', over: 'g1' })).toEqual(lanes);
  });

  it('works out what a lane or an item is dragged over', () => {
    const droppableRects = new Map<string, ReturnType<typeof rect>>([
      ['g1', { ...rect(0), height: 30, bottom: 30 }],
      ['a', rect(5)],
      ['b', rect(15)],
      ['g2', rect(40)],
      ['g3', { ...rect(60), height: 20, bottom: 80 }],
      ['c', rect(65)],
    ]);
    const containers = Array.from(droppableRects.keys(), (id) => ({ id }));
    const detect = laneCollisions(lanes);
    const over = (active: string, pointerY: number | null) =>
      detect({
        active: { id: active },
        collisionRect: rect(pointerY ?? 70),
        droppableRects,
        droppableContainers: containers,
        pointerCoordinates: pointerY === null ? null : { [ACROSS]: 50, [DOWN]: pointerY },
      } as never)[0]?.id;
    expect(over('g1', 62)).toBe('g3');
    expect(over('a', 66)).toBe('c');
    expect(over('a', 45)).toBe('g2');
    expect(over('a', null)).toBe('c');
  });

  it('reports moves and reorders from drags and the keyboard', async () => {
    const user = userEvent.setup();
    const onMoveItem = vi.fn();
    const onReorderLanes = vi.fn();
    render(
      <SortableLanes
        lanes={lanes}
        onMoveItem={onMoveItem}
        onReorderLanes={onReorderLanes}
        overlay={(item) => <span>Dragging {item}</span>}
      >
        {(shown) =>
          shown.map((lane) => (
            <SortableItem key={lane.id} id={lane.id} data-testid={lane.id}>
              <DragHandle name={lane.id} />
              <SortableLane id={lane.id}>
                {lane.items.map((item) => (
                  <SortableItem key={item} id={item}>
                    <DragHandle name={item} />
                  </SortableItem>
                ))}
              </SortableLane>
            </SortableItem>
          ))
        }
      </SortableLanes>,
    );
    screen.getByRole('button', { name: 'Move a' }).focus();
    await user.keyboard('{ArrowUp}');
    expect(onMoveItem).not.toHaveBeenCalled();
    await user.keyboard('{ArrowDown}');
    expect(onMoveItem).toHaveBeenLastCalledWith('a', [
      { id: 'g1', items: ['b', 'a'] },
      lanes[1],
      lanes[2],
    ]);
    screen.getByRole('button', { name: 'Move g2' }).focus();
    await user.keyboard('{ArrowUp}');
    expect(onReorderLanes).toHaveBeenLastCalledWith(['g2', 'g1', 'g3']);

    const drag = dnd.current!;
    onMoveItem.mockClear();
    onReorderLanes.mockClear();
    act(() => drag['onDragStart']?.({ active: { id: 'g3' } } as never));
    act(() => drag['onDragOver']?.({ active: { id: 'g3' }, over: { id: 'g1' } } as never));
    act(() => dnd.current!['onDragEnd']?.({ active: { id: 'g3' }, over: { id: 'g1' } } as never));
    expect(onReorderLanes).toHaveBeenLastCalledWith(['g3', 'g1', 'g2']);
    act(() => dnd.current!['onDragEnd']?.({ active: { id: 'g3' }, over: { id: 'g3' } } as never));
    expect(onReorderLanes).toHaveBeenCalledTimes(1);

    act(() => dnd.current!['onDragStart']?.({ active: { id: 'a' } } as never));
    act(() => dnd.current!['onDragOver']?.({ active: { id: 'a' }, over: { id: 'g2' } } as never));
    expect(
      within(screen.getByTestId('g2')).getByRole('button', { name: 'Move a' }),
    ).toBeInTheDocument();
    act(() => dnd.current!['onDragEnd']?.({ active: { id: 'a' }, over: { id: 'g2' } } as never));
    expect(onMoveItem).toHaveBeenLastCalledWith('a', [
      { id: 'g1', items: ['b'] },
      { id: 'g2', items: ['a'] },
      lanes[2],
    ]);
    expect(
      within(screen.getByTestId('g1')).getByRole('button', { name: 'Move a' }),
    ).toBeInTheDocument();

    onMoveItem.mockClear();
    act(() => dnd.current!['onDragStart']?.({ active: { id: 'a' } } as never));
    act(() => dnd.current!['onDragEnd']?.({ active: { id: 'a' }, over: { id: 'a' } } as never));
    act(() => dnd.current!['onDragOver']?.({ active: { id: 'a' }, over: { id: 'c' } } as never));
    act(() => dnd.current!['onDragEnd']?.({ active: { id: 'a' }, over: null } as never));
    act(() => dnd.current!['onDragStart']?.({ active: { id: 'a' } } as never));
    act(() => dnd.current!['onDragOver']?.({ active: { id: 'a' }, over: { id: 'c' } } as never));
    act(() => dnd.current!['onDragOver']?.({ active: { id: 'a' }, over: null } as never));
    act(() => dnd.current!['onDragCancel']?.({} as never));
    expect(onMoveItem).not.toHaveBeenCalled();
    expect(
      within(screen.getByTestId('g1')).getByRole('button', { name: 'Move a' }),
    ).toBeInTheDocument();
  });
});

it('shows the name of what’s being dragged', () => {
  render(<Dragged name="Groceries" />);
  expect(screen.getByText('Groceries')).toBeVisible();
});
