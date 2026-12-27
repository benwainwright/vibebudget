import { useState } from 'react';
import { type TargetRule } from '@budget/core';
import { type Properties } from './types.ts';

export function useTargetEditor({
  need,
  funded,
  snoozed,
  onSave,
}: Pick<Properties, 'need' | 'funded' | 'snoozed' | 'onSave'>) {
  const toGo = need === null || snoozed ? 0 : Math.max(need - funded, 0);
  const [opened, setOpened] = useState(false);
  const [shown, setShown] = useState(false);
  const save = (next: TargetRule | null) => {
    setOpened(false);
    onSave(next);
  };
  return { toGo, opened, setOpened, shown, setShown, save };
}
