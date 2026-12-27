import { act, renderHook } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { SortableContext } from '@dnd-kit/sortable';
import type { ReactNode } from 'react';
import { valueFor } from '@budget/core';
import { describe, expect, it, vi } from 'vitest';
import { useAnnouncer } from '#src/components/core/Announcer/useAnnouncer.ts';
import { DRAG_HELP } from '#src/components/core/Sortable/drag-help.ts';
import {
  HandleContext,
  LanesContext,
  ListContext,
} from '#src/components/core/Sortable/contexts.ts';
import { useDragHandle } from '#src/components/core/Sortable/DragHandle/useDragHandle.ts';
import { useSortableBody } from '#src/components/core/Sortable/SortableBody/useSortableBody.ts';
import { useSortableItem } from '#src/components/core/Sortable/SortableItem/useSortableItem.ts';
import { useSortableLane } from '#src/components/core/Sortable/SortableLane/useSortableLane.ts';
import { useLaneDragging } from '#src/components/core/Sortable/SortableLanes/useLaneDragging.ts';
import { useSortableLanes } from '#src/components/core/Sortable/SortableLanes/useSortableLanes.ts';
import { useSortableRow } from '#src/components/core/Sortable/SortableRow/useSortableRow.ts';
import { useDragSensors } from '#src/components/core/Sortable/useDragSensors.ts';
import { useItem } from '#src/components/core/Sortable/useSortableItem.ts';

const lanes = [
  { id: 'bills', items: ['rent', 'power'] },
  { id: 'fun', items: ['games'] },
];
const dragged = (active: string, over: string | null) =>
  ({ active: { id: active }, over: over === null ? null : { id: over } }) as never;

const Sorting = ({ children }: { readonly children: ReactNode }) => (
  <DndContext>
    <SortableContext items={['rent', 'power']}>{children}</SortableContext>
  </DndContext>
);

describe('useDragHandle', () => {
  it('moves the item it’s in with the arrow keys, and says where it went', () => {
    const step = vi
      .fn()
      .mockReturnValueOnce({ position: 1, of: 3 })
      .mockReturnValueOnce({ position: 2, of: 4, within: 'Bills' })
      .mockReturnValue(null);
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
      <ListContext value={{ step }}>
        <HandleContext value={{ id: 'rent' }}>{children}</HandleContext>
      </ListContext>
    );
    const { onKeyDown } = renderHook(() => useDragHandle('Rent'), { wrapper }).result.current;
    const announcer = renderHook(useAnnouncer).result;
    const press = (key: string) => {
      act(() => {
        onKeyDown({ key, preventDefault: vi.fn() } as never);
      });
      return announcer.current.spoken;
    };
    expect(press('Tab')).toBe('');
    expect(press('ArrowUp')).toBe('Rent is now 1 of 3');
    expect(press('ArrowDown')).toBe('Rent is now 2 of 4 in Bills');
    expect(press('ArrowDown')).toBe('Rent is already last');
    expect(press('ArrowUp')).toBe('Rent is already first');
    expect(step.mock.calls).toEqual([
      ['rent', -1],
      ['rent', 1],
      ['rent', 1],
      ['rent', -1],
    ]);
  });
});

describe('DRAG_HELP', () => {
  it('leaves saying where things went to the handle', () => {
    for (const say of Object.values(DRAG_HELP.announcements)) {
      expect(say()).toBeUndefined();
    }
  });
});

describe.each([
  { name: 'useItem', useIt: () => useItem({ id: 'rent', style: { color: 'red' } }) },
  {
    name: 'useSortableItem',
    useIt: () => useSortableItem({ id: 'rent', style: { color: 'red' } }),
  },
  {
    name: 'useSortableRow',
    useIt: () => useSortableRow({ 'data-row-key': 'rent', style: { color: 'red' } }),
  },
])('$name', ({ useIt }) => {
  it('keeps its own style, and says it isn’t being dragged', () => {
    const { handle, props } = renderHook(useIt, { wrapper: Sorting }).result.current;
    expect(handle.id).toBe('rent');
    expect(props).toMatchObject({ style: { color: 'red' }, 'data-dragging': 'false' });
  });
});

describe('useSortableBody', () => {
  it('is the item it’s given', () => {
    expect(
      renderHook(() => useSortableBody({ id: 'power' }), { wrapper: Sorting }).result.current.handle
        .id,
    ).toBe('power');
  });
});

describe('useSortableLane', () => {
  it('gives the items of its own lane', () => {
    const step = vi.fn();
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
      <LanesContext value={{ lanes, step }}>{children}</LanesContext>
    );
    expect(renderHook(() => useSortableLane('fun'), { wrapper }).result.current).toEqual({
      items: ['games'],
      step,
    });
  });
});

const dragging = () => {
  const [onMoveItem, onReorderLanes] = [vi.fn(), vi.fn()];
  const { result } = renderHook(() => useLaneDragging({ lanes, onMoveItem, onReorderLanes }));
  const fire = (name: 'onDragStart' | 'onDragOver' | 'onDragEnd', event: never) => {
    act(() => {
      valueFor(result.current.handlers, name)(event);
    });
  };
  return { result, fire, onMoveItem, onReorderLanes };
};

describe('useLaneDragging', () => {
  it('shows an item in another lane while it’s dragged there, then moves it', () => {
    const { result, fire, onMoveItem } = dragging();
    fire('onDragStart', dragged('rent', null));
    fire('onDragOver', dragged('rent', 'games'));
    expect(result.current.shown.find(({ id }) => id === 'fun')?.items).toContain('rent');
    fire('onDragEnd', dragged('rent', 'games'));
    expect(onMoveItem).toHaveBeenCalledWith(
      'rent',
      expect.arrayContaining([{ id: 'bills', items: ['power'] }]),
    );
    expect(result.current.drag).toBeNull();
  });

  it('puts it back when dropped where it was, nowhere, or cancelled', () => {
    const { result, fire, onMoveItem } = dragging();
    for (const over of ['rent', null]) {
      fire('onDragStart', dragged('rent', null));
      fire('onDragEnd', dragged('rent', over));
    }
    fire('onDragStart', dragged('rent', null));
    act(() => {
      result.current.handlers.onDragCancel();
    });
    expect(result.current.shown).toEqual(lanes);
    expect(onMoveItem).not.toHaveBeenCalled();
  });

  it('reorders whole lanes', () => {
    const { result, fire, onMoveItem, onReorderLanes } = dragging();
    fire('onDragStart', dragged('fun', null));
    fire('onDragOver', dragged('fun', 'bills'));
    expect(result.current.drag).toBeNull();
    fire('onDragEnd', dragged('fun', 'fun'));
    expect(onReorderLanes).not.toHaveBeenCalled();
    fire('onDragEnd', dragged('fun', 'bills'));
    expect(onReorderLanes).toHaveBeenCalledWith(['fun', 'bills']);
    expect(onMoveItem).not.toHaveBeenCalled();
  });
});

describe('useSortableLanes', () => {
  it('steps an item along, and into the next lane, but not off the end', () => {
    const onMoveItem = vi.fn();
    const { step, laneIds } = renderHook(() =>
      useSortableLanes({ lanes, onMoveItem, onReorderLanes: vi.fn() }),
    ).result.current;
    expect(laneIds).toEqual(['bills', 'fun']);
    step('rent', 1);
    expect(onMoveItem).toHaveBeenLastCalledWith('rent', [
      { id: 'bills', items: ['power', 'rent'] },
      lanes[1],
    ]);
    step('rent', -1);
    expect(onMoveItem).toHaveBeenCalledOnce();
  });
});

describe('useDragSensors', () => {
  it('drags by mouse and by touch', () => {
    expect(renderHook(useDragSensors).result.current).toHaveLength(2);
  });
});
