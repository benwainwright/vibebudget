import type { Month, TargetRule, Minor } from '@budget/core';

export interface Properties {
  name: string;
  month: Month;
  rule: TargetRule | null;
  need: Minor | null;
  funded: Minor;
  setHere: boolean;
  before: TargetRule | null;
  snoozed: boolean;
  disabled?: boolean;
  onSave: (rule: TargetRule | null) => void;
  onReset: (before: TargetRule) => void;
  onSnooze: (isSnoozed: boolean) => void;
}
