import type { Scenario } from '@budget/core';

export interface EditorProperties {
  readonly scenario: Scenario | null;
  readonly onChanged: () => void;
  readonly onClose: () => void;
  readonly onSaved: (id: string) => void;
  readonly onDeleted: () => void;
}
