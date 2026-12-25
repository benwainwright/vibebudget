import type { Scenario } from '@budget/core';

export interface EditorProperties {
  scenario: Scenario | null;
  onChanged: () => void;
  onClose: () => void;
  onSaved: (id: string) => void;
  onDeleted: () => void;
}
