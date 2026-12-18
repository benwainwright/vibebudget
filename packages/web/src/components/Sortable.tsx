import { HolderOutlined } from '@ant-design/icons';
import {
  closestCenter,
  DndContext,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DraggableAttributes,
  type DragEndEvent,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button } from 'antd';
import { createContext, useContext, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';

/** The order once one item is dropped on another's place. */
export function reordered<T extends string>(ids: readonly T[], { active, over }: Pick<DragEndEvent, 'active' | 'over'>): T[] {
  if (!over || active.id === over.id) return [...ids];
  return arrayMove([...ids], ids.indexOf(active.id as T), ids.indexOf(over.id as T));
}

/** The order once one item moves a place up or down, or null if it can't go further. */
export function movedBy<T extends string>(ids: readonly T[], id: T, by: -1 | 1): T[] | null {
  const from = ids.indexOf(id);
  const to = from + by;
  return to < 0 || to >= ids.length ? null : arrayMove([...ids], from, to);
}

interface List {
  ids: readonly string[];
  onReorder: (ids: string[]) => void;
}

const ListContext = createContext<List | null>(null);

/**
 * A list whose items are put in order by dragging their handles, with a
 * mouse or a finger. A finger holds on a handle a moment first, so the page
 * still scrolls under it.
 */
export function SortableList<T extends string>({
  ids,
  onReorder,
  children,
}: {
  ids: readonly T[];
  onReorder: (ids: T[]) => void;
  children: ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
  );
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={(event) => {
        const next = reordered(ids, event);
        if (next.some((id, index) => id !== ids[index])) onReorder(next);
      }}
    >
      <SortableContext items={[...ids]} strategy={verticalListSortingStrategy}>
        <ListContext.Provider value={{ ids, onReorder: onReorder as (ids: string[]) => void }}>{children}</ListContext.Provider>
      </SortableContext>
    </DndContext>
  );
}

interface Handle {
  id?: string;
  attributes?: DraggableAttributes;
  listeners?: ReturnType<typeof useSortable>['listeners'];
  setActivatorNodeRef?: (element: HTMLElement | null) => void;
}

const HandleContext = createContext<Handle>({});

/**
 * What an item of a sortable list needs: its handle's part, and the props for
 * itself. An item being dragged moves with the pointer; styles.css lifts it
 * over the rest.
 */
function useItem(id: string, style?: CSSProperties, disabled?: boolean) {
  const { attributes, listeners, setActivatorNodeRef, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  return {
    handle: { id, attributes, listeners, setActivatorNodeRef },
    ref: setNodeRef,
    props: { style: { ...style, transform: CSS.Translate.toString(transform), transition }, 'data-dragging': String(isDragging) },
  };
}

/** An item of a sortable list, holding the drag handle somewhere inside it. */
export function SortableItem({
  id,
  disabled,
  children,
  style,
  ...rest
}: { id: string; disabled?: boolean; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  const { handle, ref, props } = useItem(id, style, disabled);
  return (
    <HandleContext.Provider value={handle}>
      <div ref={ref} {...rest} {...props}>
        {children}
      </div>
    </HandleContext.Provider>
  );
}

/** A table row of a sortable list, for a table's `components.body.row`; the table's `rowKey` is its id. */
export function SortableRow(row: HTMLAttributes<HTMLTableRowElement> & { 'data-row-key'?: string }) {
  const { handle, ref, props } = useItem(row['data-row-key'] ?? '', row.style);
  return (
    <HandleContext.Provider value={handle}>
      <tr {...row} ref={ref} {...props} />
    </HandleContext.Provider>
  );
}

/**
 * The handle an item is dragged by. With the keyboard, the arrow keys move
 * it a place up or down.
 */
export function DragHandle({ name, disabled }: { name: string; disabled?: boolean }) {
  const { id, attributes, listeners, setActivatorNodeRef } = useContext(HandleContext);
  const { ids, onReorder } = useContext(ListContext)!;
  return (
    <Button
      ref={setActivatorNodeRef}
      type="text"
      size="small"
      icon={<HolderOutlined aria-hidden />}
      {...attributes}
      {...(disabled ? {} : listeners)}
      aria-label={`Move ${name}`}
      aria-roledescription="drag handle"
      title="Drag to move, or use the arrow keys"
      disabled={disabled}
      style={{ cursor: disabled ? undefined : 'grab', touchAction: 'none' }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        const next = movedBy(ids, id!, event.key === 'ArrowUp' ? -1 : 1);
        if (next) onReorder(next);
      }}
    />
  );
}
