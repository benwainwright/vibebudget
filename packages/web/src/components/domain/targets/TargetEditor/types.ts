import type { Month, TargetRule, Minor } from '@budget/core';

export interface Properties {
  readonly name: string;
  readonly month: Month;
  readonly rule: TargetRule | null;
  readonly need: Minor | null;
  readonly funded: Minor;
  readonly setHere: boolean;
  readonly before: TargetRule | null;
  readonly snoozed: boolean;
  readonly givenUp: Minor;
  readonly disabled?: boolean | undefined;
  readonly onSave: (rule: TargetRule) => void;
  readonly onDelete: () => void;
  readonly onReset: (before: TargetRule) => void;
  readonly onSnooze: (isSnoozed: boolean) => void;
  readonly onAskAgain: () => void;
}
