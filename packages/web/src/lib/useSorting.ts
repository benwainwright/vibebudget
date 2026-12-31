import { isAnyOf, requireNarrowed, requirePresent } from '@budget/core';
import { useState } from 'react';

export interface Sorted<Key extends string> {
  readonly key: Key;
  readonly order: 'ascend' | 'descend';
}

interface Chosen {
  readonly columnKey?: unknown;
  readonly order?: Sorted<string>['order'] | null | undefined;
}

const DIRECTIONS: ('ascend' | 'descend')[] = ['ascend', 'descend'];

export function useSorting<Key extends string>(keys: readonly Key[], usual: Sorted<Key>) {
  const [sorted, setSorted] = useState(usual);
  const isKey = (key: unknown): key is Key => isAnyOf(keys, key);
  const buildSortable = (key: Key) => ({ sorter: true, sortOrder: sorted.key === key ? sorted.order : null, sortDirections: DIRECTIONS });
  const onChange = (...changed: [unknown, unknown, Chosen | Chosen[], ...unknown[]]) => {
    const { columnKey, order } = requirePresent([changed[2]].flat()[0]);
    setSorted(order ? { key: requireNarrowed(columnKey, isKey), order } : usual);
  };
  return { sorted, sortable: buildSortable, onChange };
}
