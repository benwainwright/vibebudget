import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { TargetButtons } from './TargetButtons.tsx';
import { CustomDates } from './CustomDates.tsx';

import { MonthDayField } from './MonthDayField.tsx';
import { WeekdayField } from './WeekdayField.tsx';
import { TargetAmount } from './TargetAmount.tsx';
import { KindChoice } from './KindChoice.tsx';
import type { Month, TargetRule } from '@budget/core';
import type { ReactNode } from 'react';

import { StartNote } from './StartNote.tsx';
import { describeModeLabel } from './mode-options.ts';

import { DateField } from '#src/components/core/DateField/DateField.tsx';

import { ModeField } from '#src/components/domain/targets/TargetEditor/ModeField.tsx';

import { useTargetForm } from './useTargetForm.ts';

export interface TargetFormProperties {
  readonly month: Month;
  readonly rule: TargetRule | null;
  readonly setHere: boolean;
  readonly intro?: ReactNode;
  readonly extra?: (isShort: boolean) => ReactNode;
  readonly onCancel: () => void;
  readonly onDelete?: (() => void) | undefined;
  readonly onSave: (rule: TargetRule) => void;
}

export function TargetForm({ month, rule, setHere, intro, extra, onCancel, onDelete, onSave }: TargetFormProperties) {
  const { submit, modes, isShort, ...form } = useTargetForm({ month, rule, onSave });
  return (
    <PanelForm
      intro={intro}
      onSubmit={submit}
      buttons={<TargetButtons entered={form.entered} save={rule ? 'Save' : 'Add'} onDelete={onDelete} onCancel={onCancel} />}
    >
      <StartNote month={month} rule={rule} setHere={setHere} />
      <KindChoice {...form} />
      <TargetAmount {...form} isNew={rule === null} />
      <WeekdayField {...form} />
      <MonthDayField {...form} />
      {form.kind === 'yearly' && <DateField label="By" value={form.date} onChange={form.setDate} error={form.show(form.problems.date)} />}
      <ModeField label={describeModeLabel(form.kind)} value={form.mode} onChange={form.setMode} options={modes} />
      <CustomDates {...form} />
      {extra?.(isShort)}
    </PanelForm>
  );
}
