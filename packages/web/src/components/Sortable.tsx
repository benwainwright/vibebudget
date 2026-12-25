import { definedOnly } from '@budget/core';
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

export function reordered<T extends string>(ids: readonly T[], { active, over }: Pick<DragEndEvent, 'active' | 'over'>): T[] {
  return !over || active.id === over.id ? [...ids] : arrayMove([...ids], ids.indexOf(active.id as T), ids.indexOf(over.id as T));
}

export function movedBy<T extends string>({ ids, id, by }: { ids: readonly T[]; id: T; by: -1 | 1 }): T[] | null {
  const from = ids.indexOf(id);
  const to = from + by;
  return to < 0 || to >= ids.length ? null : arrayMove([...ids], from, to);
}

interface List {
  step: (id: string, by: -1 | 1) => void;
}

const ListContext = createContext<List | null>(null);

function useDragSensors() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
  );
}

function stepper(ids: readonly string[], onReorder: (ids: string[]) => void) {
  return (id: string, by: -1 | 1) => {
    const next = movedBy({ ids, id, by });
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
        if (next.some((id, index) => id !== ids.at(index))) onReorder(next);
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

function useItem({ id, style, disabled }: { id: string; style?: CSSProperties | undefined; disabled?: boolean | undefined }) {
  const { attributes, listeners, setActivatorNodeRef, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    ...definedOnly({ disabled }),
  });
  return {
    handle: { id, attributes, listeners, setActivatorNodeRef },
    ref: setNodeRef,
    props: { style: { ...style, transform: CSS.Translate.toString(transform), transition }, 'data-dragging': String(isDragging) },
  };
}

export function SortableItem({
  id,
  disabled,
  children,
  style,
  ...rest
}: { id: string; disabled?: boolean; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  const { handle, ref, props } = useItem({ id, style, disabled });
  return (
    <HandleContext.Provider value={handle}>
      <div ref={ref} {...rest} {...props}>
        {children}
      </div>
    </HandleContext.Provider>
  );
}

export function SortableBody({ id, children }: { id: string; children: ReactNode }) {
  const { handle, ref, props } = useItem({ id });
  return (
    <HandleContext.Provider value={handle}>
      <tbody ref={ref} {...props}>
        {children}
      </tbody>
    </HandleContext.Provider>
  );
}

export function SortableRow(row: HTMLAttributes<HTMLTableRowElement> & { 'data-row-key'?: string }) {
  const { handle, ref, props } = useItem({ id: row['data-row-key'] ?? '', style: row.style });
  return (
    <HandleContext.Provider value={handle}>
      <tr {...row} ref={ref} {...props} />
    </HandleContext.Provider>
  );
}

export function DragHandle({ name, disabled }: { name: string; disabled?: boolean }) {
  const { id, attributes, listeners, setActivatorNodeRef } = useContext(HandleContext);
  const { step } = useContext(ListContext)!;
  return (
    <Button
      {...definedOnly({ ref: setActivatorNodeRef, disabled })}
      type="text"
      size="small"
      icon={<HolderOutlined aria-hidden />}
      {...attributes}
      {...(disabled ? {} : listeners)}
      aria-label={`Move ${name}`}
      aria-roledescription="drag handle"
      title="Drag to move, or use the arrow keys"

      style={{ cursor: disabled ? undefined : 'grab', touchAction: 'none' }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        step(id!, event.key === 'ArrowUp' ? -1 : 1);
      }}
    />
  );
}

export interface Lane {
  id: string;
  items: string[];
}

export function fillShown(all: readonly string[], shown: readonly string[]): string[] {
  const wanted = new Set(shown);
  const next = shown.values();
  return all.map((id) => (wanted.has(id) ? (next.next().value as string) : id));
}

export function laneOf(lanes: readonly Lane[], item: UniqueIdentifier): Lane | undefined {
  return lanes.find((lane) => lane.items.includes(String(item)));
}

export function movedAcross({ lanes, item, to, index }: { lanes: readonly Lane[]; item: string; to: string; index: number }): Lane[] {
  return lanes.map((lane) => {
    const items = lane.items.filter((id) => id !== item);
    if (lane.id === to) items.splice(index, 0, item);
    return { ...lane, items };
  });
}

export function steppedBy({ lanes, item, by }: { lanes: readonly Lane[]; item: string; by: -1 | 1 }): Lane[] | null {
  const from = laneOf(lanes, item)!;
  const within = movedBy({ ids: from.items, id: item, by });
  if (within) return lanes.map((lane) => (lane === from ? { ...lane, items: within } : lane));
  const next = lanes[lanes.indexOf(from) + by];
  if (!next) return null;
  return movedAcross({ lanes, item, to: next.id, index: by === -1 ? next.items.length : 0 });
}

interface DraggedOverInput {
  lanes: readonly Lane[];
  item: UniqueIdentifier;
  over: UniqueIdentifier | null;
}

export function draggedOver({ lanes, item, over }: DraggedOverInput): Lane[] {
  const from = laneOf(lanes, item);
  const to = lanes.find((lane) => lane.id === over) ?? (over === null ? undefined : laneOf(lanes, over));
  if (!from || !to || from === to) return [...lanes];
  const index = to.id === over ? to.items.length : to.items.indexOf(String(over));
  return movedAcross({ lanes, item: String(item), to: to.id, index });
}

export function droppedOn({ lanes, item, over }: { lanes: readonly Lane[]; item: UniqueIdentifier; over: UniqueIdentifier }): Lane[] {
  return lanes.map((lane) =>
    lane.items.includes(String(item)) && lane.items.includes(String(over))
      ? { ...lane, items: arrayMove(lane.items, lane.items.indexOf(String(item)), lane.items.indexOf(String(over))) }
      : lane,
  );
}

export function laneCollisions(lanes: readonly Lane[]): CollisionDetection {
  const isLane = (id: UniqueIdentifier) => lanes.some((lane) => lane.id === id);
  return (arguments_) => {
    const laneTargets = arguments_.droppableContainers.filter((container) => isLane(container.id));
    if (isLane(arguments_.active.id)) return closestCenter({ ...arguments_, droppableContainers: laneTargets });
    const itemTargets = arguments_.droppableContainers.filter((container) => !isLane(container.id));
    const [under] = pointerWithin({ ...arguments_, droppableContainers: laneTargets });
    if (!under) return closestCenter({ ...arguments_, droppableContainers: itemTargets });
    const items = lanes.find((lane) => lane.id === under.id)!.items;
    const inLane = itemTargets.filter((container) => items.includes(String(container.id)));
    return inLane.length > 0 ? closestCenter({ ...arguments_, droppableContainers: inLane }) : [under];
  };
}

const LanesContext = createContext<{ lanes: readonly Lane[]; step: List['step'] } | null>(null);

export function SortableLanes({
  lanes,
  onReorderLanes,
  onMoveItem,
  overlay,
  children,
}: {
  lanes: readonly Lane[];
  overlay: (item: string) => ReactNode;
  onReorderLanes: (ids: string[]) => void;
  onMoveItem: (item: string, lanes: Lane[]) => void;
  children: (lanes: readonly Lane[]) => ReactNode;
}) {
  const sensors = useDragSensors();
  const [drag, setDrag] = useState<{ item: string; lanes: Lane[] } | null>(null);
  const shown = drag?.lanes ?? lanes;
  const laneIds = lanes.map((lane) => lane.id);
  const isLane = (id: UniqueIdentifier) => laneIds.includes(String(id));
  const isChanged = (next: readonly Lane[]) => next.some((lane, index) => lane.items.join(',') !== lanes.at(index)!.items.join(','));
  const step = (item: string, by: -1 | 1) => {
    const next = steppedBy({ lanes, item, by });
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
          setDrag((current) => ({
            item: String(active.id),
            lanes: draggedOver({ lanes: current?.lanes ?? lanes, item: active.id, over: over?.id ?? null }),
          }));
      }}
      onDragEnd={(event) => {
        if (isLane(event.active.id)) {
          const next = reordered(laneIds, event);
          if (next.some((id, index) => id !== laneIds.at(index))) onReorderLanes(next);
          return;
        }
        setDrag(null);
        if (!event.over) return;
        const next = droppedOn({ lanes: shown, item: event.active.id, over: event.over.id });
        if (isChanged(next)) onMoveItem(String(event.active.id), next);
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

export function SortableLane({ id, children }: { id: string; children: ReactNode }) {
  const { lanes, step } = useContext(LanesContext)!;
  return (
    <SortableContext items={lanes.find((lane) => lane.id === id)!.items} strategy={verticalListSortingStrategy}>
      <ListContext.Provider value={{ step }}>{children}</ListContext.Provider>
    </SortableContext>
  );
}
