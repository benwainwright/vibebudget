import { useState } from 'react';

const COLLAPSED_KEY = 'budget.collapsed-groups';

export function useCollapsedGroups(): [ReadonlySet<string>, (groupId: string) => void] {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
    () => new Set((localStorage.getItem(COLLAPSED_KEY) ?? '').split(',').filter(Boolean)),
  );
  const toggle = (groupId: string) => {
    const next = new Set(collapsed);
    if (!next.delete(groupId)) {
      next.add(groupId);
    }
    localStorage.setItem(COLLAPSED_KEY, [...next].join(','));
    setCollapsed(next);
  };
  return [collapsed, toggle];
}
