import type { Scenario } from '@budget/core';
import type { Base } from '#src/pages/ForecastPage/scenario/scenario.ts';

export interface EditorProperties {
  readonly scenario: Scenario | null;
  readonly onChanged: () => void;
  readonly onClose: () => void;
  readonly onSaved: (id: string) => void;
  readonly onDeleted: () => void;
}

export interface ScenarioEditorProperties extends EditorProperties {
  readonly base: Base;
}
