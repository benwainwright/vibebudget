import { createContext } from 'react';
import type { DraggableAttributes } from '@dnd-kit/core';
import type { useSortable } from '@dnd-kit/sortable';
import type { Lane } from './lanes.ts';

export interface Place {
  readonly position: number;
  readonly of: number;
  readonly within?: string | undefined;
}

interface List {
  step: (id: string, by: -1 | 1) => Place | null;
}

export const ListContext = createContext<List | null>(null);

interface Handle {
  id?: string;
  attributes?: DraggableAttributes;
  listeners?: ReturnType<typeof useSortable>['listeners'];
  setActivatorNodeRef?: (element: HTMLElement | null) => void;
}

export const HandleContext = createContext<Handle>({});

export const LanesContext = createContext<{ lanes: readonly Lane[]; step: List['step'] } | null>(
  null,
);
