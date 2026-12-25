import { HolderOutlined } from '@ant-design/icons';
import {
  closestCenter,
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  pointerWithin,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DraggableAttributes,
  type DragEndEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button } from 'antd';
import { createContext, useContext, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';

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
  /** Moves an item a place up or down, from the keyboard. */
  step: (id: string, by: -1 | 1) => void;
}

const ListContext = createContext<List | null>(null);

/**
 * A list whose items are put in order by dragging their handles, with a
 * mouse or a finger. A finger holds on a handle a moment first, so the page
 * still scrolls under it.
 */
function useDragSensors() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
  );
}

/** Calls onReorder with the order after a keyboard step, if the item can go that way. */
function stepper(ids: readonly string[], onReorder: (ids: string[]) => void) {
  return (id: string, by: -1 | 1) => {
    const next = movedBy(ids, id, by);
    if (next) onReorder(next);
  };
}

export function SortableList<T extends string>({
  ids,
  onReorder,
  children,
}: {
  ids: readonly T[];
  onReorder: (ids: T[]) => void;
  children: ReactNode;
}) {
  const sensors = useDragSensors();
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
        <ListContext.Provider value={{ step: stepper(ids, onReorder as (ids: string[]) => void) }}>{children}</ListContext.Provider>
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

/** A part of a table that's an item of a sortable list, such as a group's row with its categories' under it. */
export function SortableBody({ id, children }: { id: string; children: ReactNode }) {
  const { handle, ref, props } = useItem(id);
  return (
    <HandleContext.Provider value={handle}>
      <tbody ref={ref} {...props}>
        {children}
      </tbody>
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
  const { step } = useContext(ListContext)!;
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
        step(id!, event.key === 'ArrowUp' ? -1 : 1);
      }}
    />
  );
}

/** A list of lanes, each holding items, such as category groups and their categories. */
export interface Lane {
  id: string;
  items: string[];
}

/** The full order of a list only partly shown, once what's shown is put in a new order. The rest keep their places. */
export function fillShown(all: readonly string[], shown: readonly string[]): string[] {
  const wanted = new Set(shown);
  const next = shown.values();
  return all.map((id) => (wanted.has(id) ? (next.next().value as string) : id));
}

/** The lane an item is in. */
export function laneOf(lanes: readonly Lane[], item: UniqueIdentifier): Lane | undefined {
  return lanes.find((lane) => lane.items.includes(String(item)));
}

/** The lanes once an item is taken out of its lane and put in another at an index. */
export function movedAcross(lanes: readonly Lane[], item: string, to: string, index: number): Lane[] {
  return lanes.map((lane) => {
    const items = lane.items.filter((id) => id !== item);
    if (lane.id === to) items.splice(index, 0, item);
    return { ...lane, items };
  });
}

/**
 * The lanes once an item moves a place up or down. Past the top of its lane it
 * goes to the bottom of the lane above; past the bottom, to the top of the lane
 * below. Null if there is nowhere further to go.
 */
export function steppedBy(lanes: readonly Lane[], item: string, by: -1 | 1): Lane[] | null {
  const from = laneOf(lanes, item)!;
  const within = movedBy(from.items, item, by);
  if (within) return lanes.map((lane) => (lane === from ? { ...lane, items: within } : lane));
  const next = lanes[lanes.indexOf(from) + by];
  if (!next) return null;
  return movedAcross(lanes, item, next.id, by === -1 ? next.items.length : 0);
}

/** The lanes while an item is dragged over something: it joins the lane it is over. */
export function draggedOver(lanes: readonly Lane[], item: UniqueIdentifier, over: UniqueIdentifier | null): Lane[] {
  const from = laneOf(lanes, item);
  const to = lanes.find((lane) => lane.id === over) ?? (over === null ? undefined : laneOf(lanes, over));
  if (!from || !to || from === to) return [...lanes];
  const index = to.id === over ? to.items.length : to.items.indexOf(String(over));
  return movedAcross(lanes, String(item), to.id, index);
}

/** The lanes once an item is dropped on another in its lane: it takes that one's place. */
export function droppedOn(lanes: readonly Lane[], item: UniqueIdentifier, over: UniqueIdentifier): Lane[] {
  return lanes.map((lane) =>
    lane.items.includes(String(item)) && lane.items.includes(String(over))
      ? { ...lane, items: arrayMove(lane.items, lane.items.indexOf(String(item)), lane.items.indexOf(String(over))) }
      : lane,
  );
}

/**
 * What a dragged thing is over. A lane is only over other lanes. An item is
 * over the items of the lane under the pointer, or that lane itself when it is
 * empty, or else the nearest item.
 */
export function laneCollisions(lanes: readonly Lane[]): CollisionDetection {
  const isLane = (id: UniqueIdentifier) => lanes.some((lane) => lane.id === id);
  return (args) => {
    const laneTargets = args.droppableContainers.filter((container) => isLane(container.id));
    if (isLane(args.active.id)) return closestCenter({ ...args, droppableContainers: laneTargets });
    const itemTargets = args.droppableContainers.filter((container) => !isLane(container.id));
    const [under] = pointerWithin({ ...args, droppableContainers: laneTargets });
    if (!under) return closestCenter({ ...args, droppableContainers: itemTargets });
    const items = lanes.find((lane) => lane.id === under.id)!.items;
    const inLane = itemTargets.filter((container) => items.includes(String(container.id)));
    return inLane.length > 0 ? closestCenter({ ...args, droppableContainers: inLane }) : [under];
  };
}

const LanesContext = createContext<{ lanes: readonly Lane[]; step: List['step'] } | null>(null);

/**
 * Lanes that are put in order by dragging their handles (each lane is a
 * SortableItem), holding items that are dragged within a lane or into another
 * (each lane's items are in a SortableLane). With the keyboard, an item at
 * the end of its lane steps into the next.
 */
export function SortableLanes({
  lanes,
  onReorderLanes,
  onMoveItem,
  overlay,
  children,
}: {
  lanes: readonly Lane[];
  /** What follows the pointer while an item is dragged: the item itself stays in the list, faded, where it will land. */
  overlay: (item: string) => ReactNode;
  onReorderLanes: (ids: string[]) => void;
  /** An item has moved; `lanes` are all the lanes as they now are. */
  onMoveItem: (item: string, lanes: Lane[]) => void;
  /** Renders the lanes, as they are shown while something is dragged. */
  children: (lanes: readonly Lane[]) => ReactNode;
}) {
  const sensors = useDragSensors();
  // While an item is dragged, the lanes as they are shown, with it in the lane it is over.
  const [drag, setDrag] = useState<{ item: string; lanes: Lane[] } | null>(null);
  const shown = drag?.lanes ?? lanes;
  const laneIds = lanes.map((lane) => lane.id);
  const isLane = (id: UniqueIdentifier) => laneIds.includes(String(id));
  const changed = (next: readonly Lane[]) => next.some((lane, index) => lane.items.join() !== lanes[index]!.items.join());
  const step = (item: string, by: -1 | 1) => {
    const next = steppedBy(lanes, item, by);
    if (next) onMoveItem(item, next);
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={laneCollisions(shown)}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={({ active }) => {
        if (!isLane(active.id)) setDrag({ item: String(active.id), lanes: lanes.map((lane) => ({ ...lane, items: [...lane.items] })) });
      }}
      onDragOver={({ active, over }) => {
        if (!isLane(active.id))
          setDrag((current) => ({ item: String(active.id), lanes: draggedOver(current?.lanes ?? lanes, active.id, over?.id ?? null) }));
      }}
      onDragEnd={(event) => {
        if (isLane(event.active.id)) {
          const next = reordered(laneIds, event);
          if (next.some((id, index) => id !== laneIds[index])) onReorderLanes(next);
          return;
        }
        setDrag(null);
        // Dropped outside every lane: it goes back where it was.
        if (!event.over) return;
        const next = droppedOn(shown, event.active.id, event.over.id);
        if (changed(next)) onMoveItem(String(event.active.id), next);
      }}
      onDragCancel={() => {
        setDrag(null);
      }}
    >
      <SortableContext items={laneIds} strategy={verticalListSortingStrategy}>
        <ListContext.Provider value={{ step: stepper(laneIds, onReorderLanes) }}>
          <LanesContext.Provider value={{ lanes: shown, step }}>{children(shown)}</LanesContext.Provider>
        </ListContext.Provider>
      </SortableContext>
      <DragOverlay>{drag ? overlay(drag.item) : null}</DragOverlay>
    </DndContext>
  );
}

/** The items of one lane of SortableLanes. */
export function SortableLane({ id, children }: { id: string; children: ReactNode }) {
  const { lanes, step } = useContext(LanesContext)!;
  return (
    <SortableContext items={lanes.find((lane) => lane.id === id)!.items} strategy={verticalListSortingStrategy}>
      <ListContext.Provider value={{ step }}>{children}</ListContext.Provider>
    </SortableContext>
  );
}
